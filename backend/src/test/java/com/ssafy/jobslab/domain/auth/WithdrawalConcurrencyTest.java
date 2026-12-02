package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.*;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import com.ssafy.jobslab.domain.analysis.service.AnalysisSnapshotWriter;
import com.ssafy.jobslab.domain.experience.ExperienceService;
import com.ssafy.jobslab.domain.posting.ScrapController;
import com.ssafy.jobslab.global.error.ApiException;

@SpringBootTest
@ActiveProfiles("test")
class WithdrawalConcurrencyTest {
    @Autowired JdbcTemplate db;
    @Autowired WithdrawalService withdrawals;
    @Autowired ExperienceService experiences;
    @Autowired AnalysisSnapshotWriter snapshots;
    @Autowired UserController users;
    @Autowired ScrapController scraps;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    @Test void concurrentMutationsCannotRecreateDataAfterWithdrawal() throws Exception {
        String login = "withdraw-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nickname");
        long id = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
        var principal = new AuthController.UserResponse(id, login, "nickname", "USER");
        var auth = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
        db.update("INSERT INTO job_posting(provider,title,company,job_role_id,career_condition) VALUES ('TEST','race posting','test',1,'ANY')");
        long postingId = db.queryForObject("SELECT id FROM job_posting WHERE title='race posting'", Long.class);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(5);
        try {
            Future<?> withdrawal = executor.submit(() -> tx.executeWithoutResult(status -> {
                withdrawals.withdraw(id, "password123");
                ready.countDown();
                try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
            }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> experience = executor.submit(() -> experiences.create(id, new ExperienceService.Request(LocalDate.now(), "SELF", "test", null, List.of(new ExperienceService.TagInput(1L, 1)))));
            Future<?> analysis = executor.submit(() -> snapshots.create(id, LocalDate.now(), LocalDate.now()));
            Future<?> profile = executor.submit(() -> users.saveProfile(principal, new UserController.Profile(60, null, null, null, null)));
            Future<?> scrap = executor.submit(() -> scraps.create(auth, new ScrapController.Create(postingId, "interest", null)));
            assertThatThrownBy(() -> experience.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            for (Future<?> mutation : List.of(experience, analysis, profile, scrap)) {
                assertThatThrownBy(() -> mutation.get(5, TimeUnit.SECONDS)).isInstanceOf(ExecutionException.class).hasCauseInstanceOf(ApiException.class);
            }
            assertThat(db.queryForObject("SELECT COUNT(*) FROM experience WHERE user_id=?", Integer.class, id)).isZero();
            assertThat(db.queryForObject("SELECT COUNT(*) FROM analysis_snapshot WHERE user_id=?", Integer.class, id)).isZero();
            assertThat(db.queryForObject("SELECT COUNT(*) FROM user_profile WHERE user_id=?", Integer.class, id)).isZero();
            assertThat(db.queryForObject("SELECT COUNT(*) FROM scrap WHERE user_id=?", Integer.class, id)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }
}
