package com.ssafy.jobslab.domain.experience;

import static org.assertj.core.api.Assertions.*;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import com.ssafy.jobslab.domain.auth.WithdrawalService;

/** B1 역량 추천(skill_tag_suggestion)과 SKILL_TAG 작업이 경험 삭제·회원 탈퇴를 막지 않는지 본다. 행은 SQL 로 넣는다. */
@SpringBootTest
@ActiveProfiles("test")
class SkillTagDeletionTest {
    @Autowired JdbcTemplate db;
    @Autowired ExperienceService experiences;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;

    private long user(String prefix) {
        String login = prefix + "-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nickname");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private long experience(long userId) {
        return experiences.create(userId, new ExperienceService.Request(LocalDate.now(), "SELF", "skill tag deletion test", null, List.of(new ExperienceService.TagInput(1L, 1))));
    }
    /** SKILL_TAG 작업 한 건(결과·호출 기록 포함)과 그 작업의 추천 두 건을 만들고 작업 id 를 돌려준다. */
    private long skillTagJob(long userId, long experienceId) {
        db.update("INSERT INTO ai_job(owner_id,experience_id,feature,status,idempotency_key) VALUES (?,?,'SKILL_TAG','SUCCEEDED',?)", userId, experienceId, UUID.randomUUID().toString());
        long job = db.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
        db.update("INSERT INTO ai_result(ai_job_id,body,validated) VALUES (?,'{\"suggestions\":[]}',TRUE)", job);
        db.update("INSERT INTO ai_call_log(ai_job_id,token_usage,latency_ms) VALUES (?,10,10)", job);
        db.update("INSERT INTO skill_tag_suggestion(experience_id,ai_job_id,competency_id,experience_revision,suggestion_rank,suggested_level,reason) VALUES (?,?,2,1,1,1,'r')", experienceId, job);
        db.update("INSERT INTO skill_tag_suggestion(experience_id,ai_job_id,competency_id,experience_revision,suggestion_rank,suggested_level,decision) VALUES (?,?,3,1,2,2,'REJECTED')", experienceId, job);
        return job;
    }
    private int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    @Test void 경험을_지우면_그_경험의_추천과_결과만_지우고_SKILL_TAG_작업_행은_experience_id만_비워_남긴다() {
        long owner = user("st-exp");
        long exp = experience(owner), other = experience(owner);
        long job = skillTagJob(owner, exp), otherJob = skillTagJob(owner, other);

        assertThatCode(() -> experiences.delete(owner, exp)).doesNotThrowAnyException();

        assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", exp)).isZero();
        assertThat(count("SELECT COUNT(*) FROM skill_tag_suggestion WHERE experience_id=?", exp)).isZero();
        // 작업 행은 하루 한도(countJobsSince)에 계속 세도록 남기고 대상 경험만 비운다.
        assertThat(count("SELECT COUNT(*) FROM ai_job WHERE id=?", job)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM ai_job WHERE id=? AND experience_id IS NULL AND feature='SKILL_TAG' AND owner_id=?", job, owner)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM ai_result WHERE ai_job_id=?", job)).isZero();
        assertThat(count("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id=?", job)).isZero();
        // 다른 경험의 추천·작업은 그대로다.
        assertThat(count("SELECT COUNT(*) FROM skill_tag_suggestion WHERE experience_id=?", other)).isEqualTo(2);
        assertThat(count("SELECT COUNT(*) FROM ai_job WHERE id=?", otherJob)).isEqualTo(1);
    }

    @Test void 경험을_지워도_끝난_SKILL_TAG_작업의_updated_at은_바뀌지_않는다() {
        long owner = user("st-time");
        long exp = experience(owner);
        long job = skillTagJob(owner, exp);
        // ON UPDATE CURRENT_TIMESTAMP 가 바꿀 수 있게 과거의 고정 시각을 넣는다. finishedAt(완료 시각)이 이 값이다.
        db.update("UPDATE ai_job SET updated_at = TIMESTAMP '2026-12-08 17:57:27' WHERE id = ?", job);

        experiences.delete(owner, exp);

        assertThat(count("SELECT COUNT(*) FROM ai_job WHERE id=? AND experience_id IS NULL", job)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT updated_at FROM ai_job WHERE id=?", java.sql.Timestamp.class, job).toLocalDateTime())
                .isEqualTo(java.time.LocalDateTime.of(2026, 12, 8, 17, 57, 27));
    }

    @Test void 탈퇴하면_추천과_작업이_모두_지워지고_다른_회원의_것은_그대로다() {
        long leaver = user("st-leave"), other = user("st-other");
        long mine = experience(leaver), theirs = experience(other);
        long myJob = skillTagJob(leaver, mine), theirJob = skillTagJob(other, theirs);

        assertThatCode(() -> withdrawals.withdraw(leaver, "password123")).doesNotThrowAnyException();

        assertThat(count("SELECT COUNT(*) FROM skill_tag_suggestion WHERE experience_id=?", mine)).isZero();
        assertThat(count("SELECT COUNT(*) FROM ai_job WHERE owner_id=?", leaver)).isZero();
        assertThat(count("SELECT COUNT(*) FROM ai_result WHERE ai_job_id=?", myJob)).isZero();
        assertThat(count("SELECT COUNT(*) FROM skill_tag_suggestion WHERE experience_id=?", theirs)).isEqualTo(2);
        assertThat(count("SELECT COUNT(*) FROM ai_job WHERE id=?", theirJob)).isEqualTo(1);
    }
}
