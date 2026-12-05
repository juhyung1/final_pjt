package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.*;
import java.sql.Date;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.posting.service.AdminPostingService;
import com.ssafy.jobslab.global.error.ApiException;

/** JL19·JL20 테이블 2개(application, user_schedule)의 제약을 본다. API 는 아직 없어 행은 SQL 로 넣는다. */
@SpringBootTest
@ActiveProfiles("test")
class ApplicationScheduleTablesTest {
    @Autowired JdbcTemplate db;
    @Autowired AdminPostingService adminPostings;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;

    private long user(String prefix) {
        String login = prefix + "-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nickname");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private long posting() {
        String external = "tables-" + UUID.randomUUID();
        db.update("INSERT INTO job_posting(provider,external_id,title,company,job_role_id,career_condition) VALUES ('MANUAL',?,'공고','회사',1,'ANY')", external);
        return db.queryForObject("SELECT id FROM job_posting WHERE external_id=?", Long.class, external);
    }
    private void application(long userId, long postingId, String status) {
        db.update("INSERT INTO application(user_id,posting_id,status) VALUES (?,?,?)", userId, postingId, status);
    }
    private void schedule(long userId, Long postingId, String type, String date) {
        db.update("INSERT INTO user_schedule(user_id,posting_id,type,title,schedule_date) VALUES (?,?,?,'일정',?)", userId, postingId, type, Date.valueOf(date));
    }
    private int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    @Test void 같은_사용자가_같은_공고에_지원_상태를_두_번_넣을_수_없고_다른_공고나_다른_사용자는_된다() {
        long me = user("app-me"), other = user("app-other");
        long first = posting(), second = posting();
        application(me, first, "PLANNED");

        assertThatThrownBy(() -> application(me, first, "APPLIED")).isInstanceOf(DataIntegrityViolationException.class);

        application(me, second, "PLANNED");
        application(other, first, "PLANNED");
        assertThat(count("SELECT COUNT(*) FROM application WHERE user_id=?", me)).isEqualTo(2);
        assertThat(count("SELECT COUNT(*) FROM application WHERE posting_id=?", first)).isEqualTo(2);
    }

    @Test void 지원_상태는_없는_사용자나_없는_공고를_가리킬_수_없다() {
        long me = user("app-fk"), postingId = posting();
        assertThatThrownBy(() -> application(Long.MAX_VALUE, postingId, "PLANNED")).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> application(me, Long.MAX_VALUE, "PLANNED")).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test void 일정은_공고_없이도_넣고_같은_날짜에_여러_건도_넣을_수_있다() {
        long me = user("sch-me");
        long postingId = posting();
        schedule(me, null, "ETC", "2026-12-10");
        schedule(me, null, "ETC", "2026-12-10");
        schedule(me, postingId, "DEADLINE", "2026-12-10");

        assertThat(count("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND schedule_date=?", me, Date.valueOf("2026-12-10"))).isEqualTo(3);
        assertThat(count("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND posting_id IS NULL AND schedule_time IS NULL AND memo IS NULL", me)).isEqualTo(2);
    }

    @Test void 일정은_없는_공고를_가리킬_수_없다() {
        long me = user("sch-fk");
        assertThatThrownBy(() -> schedule(me, Long.MAX_VALUE, "DEADLINE", "2026-12-10")).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test void 지원_상태나_일정이_연결된_공고는_운영자도_지울_수_없다() {
        long me = user("del-me");
        long withApplication = posting(), withSchedule = posting(), free = posting();
        application(me, withApplication, "APPLIED");
        schedule(me, withSchedule, "INTERVIEW", "2026-12-11");

        for (long id : new long[] { withApplication, withSchedule }) {
            assertThatThrownBy(() -> adminPostings.delete(id)).isInstanceOfSatisfying(ApiException.class, e -> {
                assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                assertThat(e.getCode()).isEqualTo("POSTING_IN_USE");
            });
            assertThat(count("SELECT COUNT(*) FROM job_posting WHERE id=?", id)).isEqualTo(1);
        }
        adminPostings.delete(free);
        assertThat(count("SELECT COUNT(*) FROM job_posting WHERE id=?", free)).isZero();
    }

    @Test void 지원_상태와_일정이_있어도_탈퇴는_막히지_않는다() {
        long leaver = user("wd-leave");
        long postingId = posting();
        application(leaver, postingId, "APPLIED");
        schedule(leaver, postingId, "DEADLINE", "2026-12-12");

        // users 행은 비활성화만 하므로 FK 에 걸리지 않는다. 두 테이블의 행 삭제는 이인지(WithdrawalService) 후속 작업이다.
        assertThatCode(() -> withdrawals.withdraw(leaver, "password123")).doesNotThrowAnyException();
        assertThat(db.queryForObject("SELECT status FROM users WHERE id=?", String.class, leaver)).isEqualTo("WITHDRAWN");
    }
}
