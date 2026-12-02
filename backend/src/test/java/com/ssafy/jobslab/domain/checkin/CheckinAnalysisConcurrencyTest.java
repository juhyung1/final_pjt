package com.ssafy.jobslab.domain.checkin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.UUID;
import java.util.concurrent.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.analysis.service.AnalysisSnapshotWriter;

@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class CheckinAnalysisConcurrencyTest {
    @Autowired JdbcTemplate db;
    @Autowired CheckinService checkins;
    @Autowired AnalysisSnapshotWriter snapshots;
    @Autowired AnalysisService analyses;
    @Autowired TransactionTemplate tx;
    long user, experience, checkin;
    final LocalDate date = LocalDate.of(2026, 11, 2);

    @BeforeEach void setup() {
        String login = "lock-" + UUID.randomUUID();
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','test','test')", login);
        user = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,'2026-11-02','SELF','test')", user);
        experience = db.queryForObject("SELECT id FROM experience WHERE user_id=?", Long.class, user);
        checkin = checkins.create(user, request(4)).id();
    }

    CheckinService.Request request(int retry) {
        return new CheckinService.Request(experience, 1L, "OTHER", retry, null, null, date);
    }

    @Test void 분석이_먼저_시작되면_완료_후_수정이_분석을_stale로_표시한다() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try {
            Future<Long> snapshot = executor.submit(() -> tx.execute(status -> {
                long id = snapshots.create(user, date, date);
                ready.countDown();
                await(release);
                return id;
            }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> update = executor.submit(() -> checkins.update(user, checkin, request(2)));
            assertThatThrownBy(() -> update.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            long id = snapshot.get(5, TimeUnit.SECONDS);
            update.get(5, TimeUnit.SECONDS);
            assertThat(analyses.getAnalysis(user, id).status()).isEqualTo("STALE");
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 수정이_먼저_시작되면_분석은_완료된_변경을_읽는다() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try {
            Future<?> update = executor.submit(() -> tx.executeWithoutResult(status -> {
                checkins.update(user, checkin, request(2));
                ready.countDown();
                await(release);
            }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<Long> snapshot = executor.submit(() -> snapshots.create(user, date, date));
            assertThatThrownBy(() -> snapshot.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            update.get(5, TimeUnit.SECONDS);
            long id = snapshot.get(5, TimeUnit.SECONDS);
            assertThat(analyses.getAnalysis(user, id).status()).isEqualTo("CURRENT");
            assertThat(analyses.getEvidence(user, id, 1L).items()).anyMatch(item -> Integer.valueOf(2).equals(item.retryIntent()));
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    private static void await(CountDownLatch latch) {
        try { if (!latch.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
    }
}
