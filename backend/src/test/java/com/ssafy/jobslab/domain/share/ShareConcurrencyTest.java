package com.ssafy.jobslab.domain.share;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.ZoneId;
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

import com.ssafy.jobslab.domain.analysis.dto.AnalysisCreateRequest;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.experience.ExperienceService;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.CreatedShare;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRequest;
import com.ssafy.jobslab.domain.share.service.ShareService;
import com.ssafy.jobslab.domain.share.service.SharedViewService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실제로 커밋되는 트랜잭션 둘을 겹쳐 공유 만들기·다시 만들기와 탈퇴, 같은 사람의 동시 만들기를 확인한다 (TeamConcurrencyTest 와 같은 방식).
 * 한쪽 트랜잭션을 커밋 직전에 멈춰 두고 다른 쪽이 "users 행 잠금에서 기다리는지"와 "기다린 뒤 어떻게 끝나는지"를 본다.
 * 잠금이 없으면 기다리지 않고 지워지는 회원의 공유 행을 만들거나(FK 오류·되살아남), 열린 개수 5개를 넘긴다.
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ShareConcurrencyTest {

    @Autowired JdbcTemplate db;
    @Autowired ShareService shares;
    @Autowired SharedViewService views;
    @Autowired ExperienceService experiences;
    @Autowired AnalysisService analyses;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "share-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    /** 경험 한 건을 기록하고 그 기간으로 분석한 뒤 분석 id 를 돌려준다. */
    long analysisOf(long owner) {
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        experiences.create(owner, new ExperienceService.Request(today, "SELF", "share race", null, List.of(new ExperienceService.TagInput(1L, 1))));
        return analyses.create(owner, new AnalysisCreateRequest(today.minusDays(3), today), null).id();
    }

    ShareRequest request(long analysis) {
        return new ShareRequest(analysis, 1L, false, false, null);
    }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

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

    @Test void 탈퇴_처리_중인_회원의_공유_만들기는_탈퇴가_끝난_뒤_401로_실패하고_행이_남지_않는다() throws Exception {
        long owner = user();
        long analysis = analysisOf(owner);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 인증(잠금 없는 읽기)은 ACTIVE 를 본다. 이후 users 행 잠금에서 기다려야 한다.
            Future<?> create = executor.submit(() -> shares.create(owner, request(analysis)));
            assertBlocked(create);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(create, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_회원의_다시_만들기는_탈퇴가_끝난_뒤_401로_실패하고_공유_행이_되살아나지_않는다() throws Exception {
        long owner = user();
        long analysis = analysisOf(owner);
        CreatedShare first = shares.create(owner, request(analysis));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> renew = executor.submit(() -> shares.renew(owner, first.id(), null));
            assertBlocked(renew);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(renew, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 같은_회원이_동시에_여덟_번_만들어도_열린_공유는_5개를_넘지_않고_나머지는_409_SHARE_LIMIT() throws Exception {
        long owner = user();
        long analysis = analysisOf(owner);
        int attempts = 8;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<CreatedShare>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) futures.add(executor.submit(() -> { start.await(); return shares.create(owner, request(analysis)); }));
            start.countDown();
            int succeeded = 0, limited = 0;
            for (Future<CreatedShare> f : futures) {
                try { f.get(10, TimeUnit.SECONDS); succeeded++; }
                catch (ExecutionException ex) {
                    assertThat(ex.getCause()).isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT); assertThat(e.getCode()).isEqualTo("SHARE_LIMIT"); });
                    limited++;
                }
            }
            assertThat(succeeded).isEqualTo(5);
            assertThat(limited).isEqualTo(3);
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=? AND revoked_at IS NULL", owner)).isEqualTo(5);
        } finally { executor.shutdownNow(); }
    }

    @Test void 같은_공유를_동시에_다시_만들면_차례로_처리되어_열린_링크가_하나씩_늘지_않고_옛_행은_회수된다() throws Exception {
        long owner = user();
        long analysis = analysisOf(owner);
        CreatedShare first = shares.create(owner, request(analysis));
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<CreatedShare> one = executor.submit(() -> { start.await(); return shares.renew(owner, first.id(), null); });
            Future<CreatedShare> two = executor.submit(() -> { start.await(); return shares.renew(owner, first.id(), null); });
            start.countDown();
            CreatedShare a = one.get(10, TimeUnit.SECONDS), b = two.get(10, TimeUnit.SECONDS);
            assertThat(a.token()).isNotEqualTo(b.token());
            // 옛 행 1개는 회수, 새 행 2개는 열림. users 잠금이 둘을 차례로 처리해 FK 오류·교착이 없다
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=? AND revoked_at IS NOT NULL", owner)).isEqualTo(1);
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=? AND revoked_at IS NULL", owner)).isEqualTo(2);
        } finally { executor.shutdownNow(); }
    }

    // ---- 탈퇴와 겹치는 경쟁의 나머지 (JL15 × 탈퇴) ----

    @Test void 탈퇴_처리_중인_회원의_회수는_탈퇴가_끝난_뒤_401로_실패하고_공유_행이_남지_않는다() throws Exception {
        long owner = user();
        CreatedShare share = shares.create(owner, request(analysisOf(owner)));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> revoke = executor.submit(() -> shares.revoke(owner, share.id()));
            assertBlocked(revoke);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(revoke, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 만들기가_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_오류_없이_끝나고_공유_행이_남지_않는다() throws Exception {
        long owner = user();
        long analysis = analysisOf(owner);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> create = holdOpen(executor, ready, release, () -> shares.create(owner, request(analysis)));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal); // 만들기가 users 행을 잠가 두었다
            release.countDown();
            create.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS); // 새 share_link 행 때문에 FK 오류가 나면 여기서 실패한다
            assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", owner)).isZero();
            assertThat(count("SELECT COUNT(*) FROM analysis_snapshot WHERE user_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴가_커밋되기_전에_시작한_공개_조회는_열람_횟수_기록에서_기다렸다가_오류_없이_끝나고_커밋_뒤_링크는_404다() throws Exception {
        long owner = user();
        CreatedShare share = shares.create(owner, request(analysisOf(owner)));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 공개 조회는 users 잠금에 끼지 않아 커밋된 옛 상태를 읽지만, 끝에서 share_link 행(탈퇴가 지우는 중)의 열람 횟수를 올리려 기다린다.
            Future<?> view = executor.submit(() -> views.view(share.token()));
            assertBlocked(view);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThat(view.get(5, TimeUnit.SECONDS)).isNotNull(); // 지워진 행에 대한 UPDATE 는 0건일 뿐 오류가 아니다
            assertThatThrownBy(() -> views.view(share.token())).isInstanceOfSatisfying(ApiException.class,
                    e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND); assertThat(e.getCode()).isEqualTo("SHARE_NOT_FOUND"); });
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴와_공개_조회를_여러_번_동시에_겹쳐도_허용된_상태_코드만_나오고_끝나면_링크는_404다() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 5; round++) {
                long owner = user();
                CreatedShare share = shares.create(owner, request(analysisOf(owner)));
                var start = new CountDownLatch(1);
                Future<?> withdrawal = executor.submit(() -> { start.await(); withdrawals.withdraw(owner, "password123"); return null; });
                Future<Object> view = executor.submit(() -> {
                    start.await();
                    try { return views.view(share.token()); }
                    catch (ApiException e) { return e; }
                });
                start.countDown();
                withdrawal.get(5, TimeUnit.SECONDS);
                Object result = view.get(5, TimeUnit.SECONDS);
                // 200(탈퇴 전에 읽음), 404(탈퇴 뒤), 410(읽는 사이 분석이 지워짐)만 허용한다. 500 이나 FK 오류는 실패다.
                if (result instanceof ApiException e) {
                    assertThat(e.getStatus()).isIn(HttpStatus.NOT_FOUND, HttpStatus.GONE);
                }
                assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", owner)).isZero();
                assertThatThrownBy(() -> views.view(share.token())).isInstanceOfSatisfying(ApiException.class,
                        e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
            }
        } finally { executor.shutdownNow(); }
    }

}
