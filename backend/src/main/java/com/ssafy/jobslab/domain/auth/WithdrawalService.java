package com.ssafy.jobslab.domain.auth;

import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.ssafy.jobslab.global.error.ApiException;

@Service
public class WithdrawalService {
    private final JdbcTemplate db;
    private final PasswordEncoder encoder;
    public WithdrawalService(JdbcTemplate db, PasswordEncoder encoder) { this.db = db; this.encoder = encoder; }

    /** 비밀번호 회원은 비밀번호로 확인한다. */
    @Transactional
    public void withdraw(long id, String password) {
        withdraw(id, password, false);
    }

    /**
     * 본인 확인 뒤 탈퇴. 비밀번호가 있는 회원은 비밀번호가 맞아야 하고, 구글로 가입해 비밀번호가 없는 회원(빈 값)은
     * 방금(5분 안) 같은 구글 계정으로 다시 인증했어야 한다(googleReauthed, GoogleLoginService.consumeReauth). 아니면 400 REAUTH_REQUIRED.
     */
    @Transactional
    public void withdraw(long id, String password, boolean googleReauthed) {
        var hashes = db.query("SELECT password_hash FROM users WHERE id=? AND status='ACTIVE' FOR UPDATE", (rs, n) -> rs.getString(1), id);
        if (hashes.isEmpty())
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "비밀번호가 올바르지 않아요.");
        String hash = hashes.get(0);
        if (hash == null || hash.isEmpty()) {
            if (!googleReauthed)
                throw new ApiException(HttpStatus.BAD_REQUEST, "REAUTH_REQUIRED", "탈퇴하려면 구글 계정으로 한 번 더 확인해 주세요.");
        } else if (password == null || password.getBytes(StandardCharsets.UTF_8).length > 72 || !encoder.matches(password, hash)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "비밀번호가 올바르지 않아요.");
        }

        // 내 경험 행을 먼저 잠근다(ExperienceService.delete 와 같은 순서: users → experience). 팀원의 피드백 쓰기(FeedbackService.create)가
        // 경험 행을 잠그고 커밋하기 전이면 여기서 기다렸다가 그 피드백까지 지운다. 잠그지 않으면 아래 DELETE 가 커밋 전 피드백을 못 보고
        // 경험을 지우다 FK 오류(500)로 탈퇴가 실패한다.
        db.queryForList("SELECT id FROM experience WHERE user_id=? FOR UPDATE", Long.class, id);
        // 글은 보존하되 삭제할 실험에 대한 연결을 끊는다.
        db.update("UPDATE post SET experiment_id=NULL WHERE experiment_id IN (SELECT id FROM experiment WHERE owner_id=?)", id);
        db.update("DELETE FROM certification WHERE participation_id IN (SELECT id FROM participation WHERE user_id=?)", id);
        db.update("DELETE FROM participation WHERE user_id=?", id);
        db.update("DELETE FROM retrospective WHERE experiment_id IN (SELECT id FROM experiment WHERE owner_id=?)", id);
        db.update("DELETE FROM experiment WHERE owner_id=?", id);
        db.update("DELETE FROM experiment_proposal WHERE user_id=?", id);
        // B1 역량 추천은 내 경험과 내 AI 작업을 FK 로 가리키므로 ai_result 보다 먼저 지운다.
        db.update("DELETE FROM skill_tag_suggestion WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM ai_result WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id=?)", id);
        db.update("DELETE FROM ai_call_log WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id=?)", id);
        db.update("DELETE FROM ai_job WHERE owner_id=?", id);
        // 공유 링크는 탈퇴하면 지운다. 이후 링크는 404다(내가 만든 링크와 내 분석을 가리키는 링크 모두).
        db.update("DELETE FROM share_link WHERE owner_id=? OR snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id=?)", id, id);
        db.update("DELETE FROM analysis_score WHERE snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id=?)", id);
        db.update("DELETE FROM analysis_evidence WHERE snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id=?)", id);
        db.update("DELETE FROM analysis_snapshot WHERE user_id=?", id);
        db.update("DELETE FROM checkin WHERE user_id=?", id);
        // 깃허브 근거 링크는 내 경험에 붙은 것과 내가 올린 것을 모두 지운다.
        db.update("DELETE FROM evidence_link WHERE user_id=? OR experience_id IN (SELECT id FROM experience WHERE user_id=?)", id, id);
        // 내 경험에 달린 피드백·공유는 경험과 함께 지운다. 남의 경험에 쓴 피드백과 내가 만든 팀은 남긴다(users 행이 남아 "탈퇴한 사용자"로 보인다).
        db.update("DELETE FROM peer_feedback WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM team_share WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM experience_competency WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM experience WHERE user_id=?", id);
        db.update("DELETE FROM scrap WHERE user_id=?", id);
        db.update("DELETE FROM password_reset_token WHERE user_id=?", id);
        db.update("DELETE FROM live_scrap WHERE user_id=?", id);
        // 지원 상태는 메모에 개인 내용이 있을 수 있어 지운다(JL19).
        db.update("DELETE FROM application WHERE user_id=?", id);
        db.update("DELETE FROM live_application WHERE user_id=?", id);
        // 내가 쓴 자소서(12/23).
        db.update("DELETE FROM cover_letter WHERE user_id=?", id);
        // 내 일정도 제목·메모에 개인 내용이 있을 수 있어 지운다(JL20).
        db.update("DELETE FROM user_schedule WHERE user_id=?", id);
        db.update("DELETE FROM follow WHERE follower_id=? OR followee_id=?", id, id);
        db.update("DELETE FROM team_member WHERE user_id=?", id);
        db.update("DELETE FROM user_interest_role WHERE user_id=?", id);
        // GitHub 연결 해제. 토큰은 저장하지 않으므로 행만 지운다.
        db.update("DELETE FROM oauth_account WHERE user_id=?", id);
        // 받은 알림은 지운다. 내가 actor 인 알림은 남긴다(users 행이 남아 FK 안전, "탈퇴한 사용자"로 보인다).
        db.update("DELETE FROM notification WHERE user_id=?", id);
        // 멘토 신청의 소개·경력은 개인 내용이라 지운다.
        db.update("DELETE FROM mentor_application WHERE user_id=?", id);
        db.update("DELETE FROM user_profile WHERE user_id=?", id);
        db.update("UPDATE users SET status='WITHDRAWN', name='', nickname='탈퇴한 사용자', password_hash='' WHERE id=?", id);
    }
}
