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

    @Transactional
    public void withdraw(long id, String password) {
        var hashes = db.query("SELECT password_hash FROM users WHERE id=? AND status='ACTIVE' FOR UPDATE", (rs, n) -> rs.getString(1), id);
        if (hashes.isEmpty() || password.getBytes(StandardCharsets.UTF_8).length > 72 || !encoder.matches(password, hashes.get(0)))
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "비밀번호가 올바르지 않아요.");

        // 글은 보존하되 삭제할 실험에 대한 연결을 끊는다.
        db.update("UPDATE post SET experiment_id=NULL WHERE experiment_id IN (SELECT id FROM experiment WHERE owner_id=?)", id);
        db.update("DELETE FROM certification WHERE participation_id IN (SELECT id FROM participation WHERE user_id=?)", id);
        db.update("DELETE FROM participation WHERE user_id=?", id);
        db.update("DELETE FROM retrospective WHERE experiment_id IN (SELECT id FROM experiment WHERE owner_id=?)", id);
        db.update("DELETE FROM experiment WHERE owner_id=?", id);
        db.update("DELETE FROM experiment_proposal WHERE user_id=?", id);
        db.update("DELETE FROM ai_result WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id=?)", id);
        db.update("DELETE FROM ai_call_log WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id=?)", id);
        db.update("DELETE FROM ai_job WHERE owner_id=?", id);
        db.update("DELETE FROM analysis_score WHERE snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id=?)", id);
        db.update("DELETE FROM analysis_evidence WHERE snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id=?)", id);
        db.update("DELETE FROM analysis_snapshot WHERE user_id=?", id);
        db.update("DELETE FROM checkin WHERE user_id=?", id);
        // 내 경험에 달린 피드백·공유는 경험과 함께 지운다. 남의 경험에 쓴 피드백과 내가 만든 팀은 남긴다(users 행이 남아 "탈퇴한 사용자"로 보인다).
        db.update("DELETE FROM peer_feedback WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM team_share WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM experience_competency WHERE experience_id IN (SELECT id FROM experience WHERE user_id=?)", id);
        db.update("DELETE FROM experience WHERE user_id=?", id);
        db.update("DELETE FROM scrap WHERE user_id=?", id);
        db.update("DELETE FROM follow WHERE follower_id=? OR followee_id=?", id, id);
        db.update("DELETE FROM team_member WHERE user_id=?", id);
        db.update("DELETE FROM user_interest_role WHERE user_id=?", id);
        db.update("DELETE FROM user_profile WHERE user_id=?", id);
        db.update("UPDATE users SET status='WITHDRAWN', name='', nickname='탈퇴한 사용자', password_hash='' WHERE id=?", id);
    }
}
