package com.ssafy.jobslab.domain.schedule;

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

import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleItem;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.WriteRequest;
import com.ssafy.jobslab.domain.schedule.service.ScheduleService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실제로 커밋되는 트랜잭션 둘을 겹쳐 일정 만들기·바꾸기·지우기와 탈퇴, 같은 사람의 동시 만들기(개수 한도)를 확인한다
 * (ApplicationConcurrencyTest 와 같은 방식). 한쪽 트랜잭션을 커밋 직전에 멈춰 두고 다른 쪽이 "users 행 잠금에서 기다리는지"와
 * "기다린 뒤 어떻게 끝나는지"를 본다. 잠금이 없으면 기다리지 않고 탈퇴한 회원의 일정이 되살아나거나, 같은 사람의 동시 만들기가 한도를 넘는다.
 * 공고가 지워지는 순간의 FK 오류(404 로 바꾸는 부분)는 H2 가 지우는 중인 부모 행을 기다리지 않아 여기서 만들 수 없다. ScheduleServiceTest 가
 * FK 오류를 던지는 가짜 매퍼로 확인하고, 실제 MySQL 에서는 변경 기록의 실서버 확인 항목에 있다(Docker 가 꺼져 있으면 미실행으로 적는다).
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ScheduleConcurrencyTest {

    @Autowired JdbcTemplate db;
    @Autowired ScheduleService schedules;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "sch-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    static WriteRequest request(String title) { return new WriteRequest("ETC", title, "2026-12-10", null, null, null); }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    int rows(long user) { return count("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", user); }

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

    // ================= 같은 사람의 동시 만들기 =================

    @Test void 같은_사람이_한도_바로_아래에서_동시에_만들면_한도를_넘지_않는다() throws Exception {
        long owner = user();
        db.update("INSERT INTO user_schedule(user_id,type,title,schedule_date) SELECT ?, 'ETC', 'x', '2026-12-10' FROM system_range(1, 495)", owner);
        int attempts = 10;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<ScheduleItem>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                String title = "동시 " + i;
                futures.add(executor.submit(() -> { start.await(); return schedules.create(owner, request(title)); }));
            }
            start.countDown();
            int created = 0, limited = 0;
            for (Future<ScheduleItem> f : futures) {
                try { f.get(10, TimeUnit.SECONDS); created++; }
                catch (ExecutionException e) {
                    // 한도 오류(409)만 허용한다. 다른 오류(500)가 있으면 실패
                    assertThat(e.getCause()).isInstanceOfSatisfying(ApiException.class, a -> assertThat(a.getCode()).isEqualTo("SCHEDULE_LIMIT"));
                    limited++;
                }
            }
            assertThat(created).as("남은 자리 5개만 만들어진다").isEqualTo(5);
            assertThat(limited).isEqualTo(5);
            assertThat(rows(owner)).as("잠금이 없으면 500 을 넘는다").isEqualTo(500);
        } finally { executor.shutdownNow(); }
    }

    @Test void 서로_다른_사람이_동시에_만들면_각자_한_줄씩_남는다() throws Exception {
        List<Long> owners = new ArrayList<>();
        for (int i = 0; i < 6; i++) owners.add(user());
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(owners.size());
        try {
            List<Future<ScheduleItem>> futures = new ArrayList<>();
            for (long owner : owners) futures.add(executor.submit(() -> { start.await(); return schedules.create(owner, request("각자")); }));
            start.countDown();
            for (Future<ScheduleItem> f : futures) assertThat(f.get(10, TimeUnit.SECONDS).id()).isPositive();
            for (long owner : owners) assertThat(rows(owner)).isEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    @Test void 같은_일정을_동시에_바꾸고_지워도_오류_없이_끝나고_행은_많아야_한_줄이다() throws Exception {
        long owner = user();
        long id = schedules.create(owner, request("처음")).id();
        int attempts = 12;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<Boolean>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                int n = i;
                futures.add(executor.submit(() -> {
                    start.await();
                    try {
                        if (n % 4 == 3) schedules.delete(owner, id); else schedules.update(owner, id, request("바꿈 " + n));
                        return true;
                    } catch (ApiException e) {
                        // 먼저 지워진 뒤의 바꾸기·지우기는 404 로 끝난다. 그 밖의 오류는 허용하지 않는다
                        assertThat(e.getCode()).isEqualTo("SCHEDULE_NOT_FOUND");
                        return false;
                    }
                }));
            }
            start.countDown();
            for (Future<Boolean> f : futures) f.get(10, TimeUnit.SECONDS);
            assertThat(rows(owner)).isLessThanOrEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    // ================= 탈퇴와 겹침 =================

    @Test void 탈퇴_처리_중인_회원의_만들기는_탈퇴가_끝난_뒤_401로_실패하고_행이_남지_않는다() throws Exception {
        long owner = user();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 인증(잠금 없는 읽기)은 ACTIVE 를 본다. 이후 users 행 잠금에서 기다려야 한다.
            Future<?> create = executor.submit(() -> schedules.create(owner, request("되살아나면 안 됨")));
            assertBlocked(create);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(create, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(rows(owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_회원의_바꾸기와_지우기도_기다렸다가_401이_된다() throws Exception {
        long owner = user();
        long id = schedules.create(owner, request("처음")).id();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(3);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> update = executor.submit(() -> schedules.update(owner, id, request("바뀜")));
            Future<?> delete = executor.submit(() -> schedules.delete(owner, id));
            assertBlocked(update);
            assertBlocked(delete);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(update, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertApiError(delete, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 만들기가_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_오류_없이_둘_다_끝난다() throws Exception {
        long owner = user();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> create = holdOpen(executor, ready, release, () -> schedules.create(owner, request("만드는 중")));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 만들기가 users 행을 잠가 두었으니 탈퇴는 기다려야 한다(잠금이 없으면 바로 끝난다)
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal);
            release.countDown();
            create.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThat(count("SELECT COUNT(*) FROM users WHERE id=? AND status='WITHDRAWN'", owner)).isEqualTo(1);
            // 만들기가 커밋된 뒤에 탈퇴가 그 일정을 지우므로 행이 남지 않는다
            assertThat(rows(owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    /** 탈퇴하면 일정도 지운다(개인 기록 삭제 정책, 명세서 16.4절). 제목·메모에 개인 내용이 있을 수 있다. assume 없이 늘 확인한다. */
    @Test void 탈퇴하면_일정_행도_지워진다() {
        long owner = user();
        long other = user();
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST',?,'회사',1,'ANY')", "wd-" + UUID.randomUUID());
        long posting = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
        schedules.create(owner, new WriteRequest("INTERVIEW", "탈퇴 뒤 남으면 안 되는 일정", "2026-12-10", "10:00", "탈퇴 뒤 남으면 안 되는 메모", posting));
        schedules.create(owner, request("두 번째"));
        schedules.create(other, request("남의 일정"));
        assertThat(rows(owner)).isEqualTo(2);

        withdrawals.withdraw(owner, "password123");

        assertThat(rows(owner)).isZero();
        // 다른 사람의 일정은 건드리지 않는다
        assertThat(rows(other)).isEqualTo(1);
    }

}
