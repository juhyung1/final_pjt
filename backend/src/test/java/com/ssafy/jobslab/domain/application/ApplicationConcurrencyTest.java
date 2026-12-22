package com.ssafy.jobslab.domain.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.LiveCopy;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.PutRequest;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.Saved;
import com.ssafy.jobslab.domain.application.service.ApplicationService;
import com.ssafy.jobslab.domain.application.service.LiveApplicationService;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.global.error.ApiException;


/**
 * 실제로 커밋되는 트랜잭션 둘을 겹쳐 지원 상태 PUT·DELETE 와 탈퇴, 같은 사람의 동시 PUT 을 확인한다 (GithubLinkConcurrencyTest 와 같은 방식).
 * 한쪽 트랜잭션을 커밋 직전에 멈춰 두고 다른 쪽이 "users 행 잠금에서 기다리는지"와 "기다린 뒤 어떻게 끝나는지"를 본다.
 * 잠금이 없으면 기다리지 않고 탈퇴한 회원의 행이 되살아나거나, 같은 사람의 동시 PUT 이 UNIQUE 충돌(500)로 실패한다.
 * 공고가 지워지는 순간의 FK 오류(404 로 바꾸는 부분)는 H2 가 지우는 중인 부모 행을 기다리지 않아 여기서 만들 수 없다. ApplicationServiceTest 가 FK 오류를 던지는
 * 가짜 매퍼로 확인하고, 실제 MySQL 에서는 변경 기록의 실서버 확인 항목에 있다.
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ApplicationConcurrencyTest {

    @Autowired JdbcTemplate db;
    @Autowired ApplicationService applications;
    @Autowired LiveApplicationService liveApplications;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "app-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long posting() {
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST',?,'회사',1,'ANY')", "race-" + UUID.randomUUID());
        return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
    }

    static PutRequest request(String status, String memo) { return new PutRequest(status, memo, null); }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    int rows(long user) { return count("SELECT COUNT(*) FROM application WHERE user_id=?", user); }

    /** 트랜잭션을 열어 work 를 하고, ready 를 연 뒤 release 가 열릴 때까지 커밋하지 않고 멈춘다. */
    Future<?> holdOpen(ExecutorService executor, CountDownLatch ready, CountDownLatch release, Runnable work) {
        return executor.submit(() -> tx.executeWithoutResult(s -> {
            work.run();
            ready.countDown();
            try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
            catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
        }));
    }

    void assertBlocked(Future<?> future) {
        assertThatThrownBy(() -> future.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
    }

    void assertApiError(Future<?> future, HttpStatus status, String code) {
        assertThatThrownBy(() -> future.get(5, TimeUnit.SECONDS)).isInstanceOf(ExecutionException.class).cause()
                .isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(status); assertThat(e.getCode()).isEqualTo(code); });
    }

    // ================= 같은 사람의 동시 PUT =================

    @Test void 같은_공고에_같은_사람이_동시에_저장해도_모두_성공하고_한_줄만_남는다() throws Exception {
        long owner = user();
        long posting = posting();
        int attempts = 10;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<Saved>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                PutRequest request = request(i % 2 == 0 ? "APPLIED" : "INTERVIEW", "메모 " + i);
                futures.add(executor.submit(() -> { start.await(); return applications.put(owner, posting, request); }));
            }
            start.countDown();
            int created = 0;
            for (Future<Saved> f : futures) {
                // 하나라도 UNIQUE 충돌(500)로 실패하면 get 이 ExecutionException 을 던진다
                if (f.get(10, TimeUnit.SECONDS).created()) created++;
            }
            assertThat(created).as("새로 만든 요청은 정확히 하나").isEqualTo(1);
            assertThat(rows(owner)).isEqualTo(1);
            // 마지막에 처리된 요청 하나의 값이 통째로 남는다(섞이지 않는다)
            String status = db.queryForObject("SELECT status FROM application WHERE user_id=?", String.class, owner);
            String memo = db.queryForObject("SELECT memo FROM application WHERE user_id=?", String.class, owner);
            assertThat(memo).startsWith("메모 ");
            int index = Integer.parseInt(memo.substring(3));
            assertThat(status).isEqualTo(index % 2 == 0 ? "APPLIED" : "INTERVIEW");
        } finally { executor.shutdownNow(); }
    }

    @Test void 서로_다른_사람이_같은_공고에_동시에_저장하면_각자_한_줄씩_남는다() throws Exception {
        long posting = posting();
        List<Long> owners = new ArrayList<>();
        for (int i = 0; i < 6; i++) owners.add(user());
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(owners.size());
        try {
            List<Future<Saved>> futures = new ArrayList<>();
            for (long owner : owners) futures.add(executor.submit(() -> { start.await(); return applications.put(owner, posting, request("APPLIED", null)); }));
            start.countDown();
            for (Future<Saved> f : futures) assertThat(f.get(10, TimeUnit.SECONDS).created()).isTrue();
            for (long owner : owners) assertThat(rows(owner)).isEqualTo(1);
            assertThat(count("SELECT COUNT(*) FROM application WHERE posting_id=?", posting)).isEqualTo(owners.size());
        } finally { executor.shutdownNow(); }
    }

    @Test void 저장과_삭제가_겹쳐도_오류_없이_끝나고_행은_많아야_한_줄이다() throws Exception {
        long owner = user();
        long posting = posting();
        int attempts = 12;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                boolean save = i % 2 == 0;
                futures.add(executor.submit(() -> {
                    start.await();
                    if (save) applications.put(owner, posting, request("APPLIED", null)); else applications.delete(owner, posting);
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> f : futures) f.get(10, TimeUnit.SECONDS);
            assertThat(rows(owner)).isLessThanOrEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    // ================= 탈퇴와 겹침 =================

    @Test void 탈퇴_처리_중인_회원의_저장은_탈퇴가_끝난_뒤_401로_실패하고_행이_남지_않는다() throws Exception {
        long owner = user();
        long posting = posting();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 인증(잠금 없는 읽기)은 ACTIVE 를 본다. 이후 users 행 잠금에서 기다려야 한다.
            Future<?> save = executor.submit(() -> applications.put(owner, posting, request("APPLIED", "되살아나면 안 됨")));
            assertBlocked(save);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(save, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(rows(owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_회원의_삭제도_기다렸다가_401이_된다() throws Exception {
        long owner = user();
        long posting = posting();
        applications.put(owner, posting, request("APPLIED", null));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> delete = executor.submit(() -> applications.delete(owner, posting));
            assertBlocked(delete);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(delete, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 저장이_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_오류_없이_둘_다_끝난다() throws Exception {
        long owner = user();
        long posting = posting();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> save = holdOpen(executor, ready, release, () -> applications.put(owner, posting, request("APPLIED", null)));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 저장이 users 행을 잠가 두었으니 탈퇴는 기다려야 한다(잠금이 없으면 바로 끝난다)
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal);
            release.countDown();
            save.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThat(count("SELECT COUNT(*) FROM users WHERE id=? AND status='WITHDRAWN'", owner)).isEqualTo(1);
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    /** 탈퇴하면 지원 상태도 지운다(개인 기록 삭제 정책, 명세서 16.4절). 메모에 개인 내용이 있을 수 있다. */
    @Test void 탈퇴하면_지원_상태_행도_지워진다() {
        long owner = user();
        long posting = posting();
        applications.put(owner, posting, request("APPLIED", "탈퇴 뒤 남으면 안 되는 메모"));
        withdrawals.withdraw(owner, "password123");
        assertThat(rows(owner)).isZero();
    }

    // ================= 실시간 공공기관 공고 (live_application) =================

    static final LiveCopy COPY = new LiveCopy("실시간 공고", "기관", null, "{}");

    int liveRows(long user) { return count("SELECT COUNT(*) FROM live_application WHERE user_id=?", user); }

    @Test void 같은_실시간_공고에_같은_사람이_동시에_저장해도_모두_성공하고_한_줄만_남는다() throws Exception {
        long owner = user();
        int attempts = 10;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<Saved>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                PutRequest request = request("APPLIED", "메모 " + i);
                futures.add(executor.submit(() -> { start.await(); return liveApplications.put(owner, 77L, request, COPY); }));
            }
            start.countDown();
            int created = 0;
            for (Future<Saved> f : futures) {
                if (f.get(10, TimeUnit.SECONDS).created()) created++;
            }
            assertThat(created).as("새로 만든 요청은 정확히 하나").isEqualTo(1);
            assertThat(liveRows(owner)).isEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    @Test void 실시간_공고_저장이_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_행을_지운다() throws Exception {
        long owner = user();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> save = holdOpen(executor, ready, release, () -> liveApplications.put(owner, 78L, request("APPLIED", null), COPY));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal);
            release.countDown();
            save.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThat(liveRows(owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

}
