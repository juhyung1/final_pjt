package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.github.mapper.GithubConnectionMapper;
import com.ssafy.jobslab.domain.github.service.GithubConnectionService;
import com.ssafy.jobslab.domain.github.service.GithubConnectionService.SaveOutcome;
import com.ssafy.jobslab.global.client.github.GithubAccount;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실제로 커밋되는 트랜잭션을 겹쳐 GitHub 연결 저장·해제를 확인한다 (GithubLinkConcurrencyTest 와 같은 방식).
 * - 탈퇴 처리 중인 회원의 연결 저장은 users 행 잠금에서 기다렸다가 탈퇴가 끝난 뒤 401 로 실패하고 연결이 되살아나지 않는다.
 * - 서로 다른 두 회원이 같은 GitHub 계정을 동시에 연결하면 한쪽만 되고 다른 쪽은 500 이 아니라 ACCOUNT_IN_USE 다.
 *   (위 확인을 통과한 뒤 UNIQUE 에 걸리는 길은 가짜 매퍼로 결정적으로 만들어 본다.)
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GithubConnectionConcurrencyTest {

    @DynamicPropertySource
    static void githubProperties(DynamicPropertyRegistry registry) { FakeGithubServer.register(registry); }

    @Autowired JdbcTemplate db;
    @Autowired GithubConnectionService connections;
    @Autowired GithubConnectionMapper mapper;
    @Autowired AnalysisInputLock userLock;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "gh-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    GithubAccount account(long id) { return new GithubAccount(String.valueOf(id), "login-" + id); }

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

    @Test void 탈퇴_처리_중인_회원의_연결_저장은_탈퇴가_끝난_뒤_401로_실패하고_연결이_되살아나지_않는다() throws Exception {
        long owner = user();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 잠금 없는 읽기는 ACTIVE 를 본다. users 행 잠금에서 기다려야 한다.
            Future<SaveOutcome> connect = executor.submit(() -> connections.connect(owner, account(900_001)));
            assertBlocked(connect);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThatThrownBy(() -> connect.get(5, TimeUnit.SECONDS)).isInstanceOf(ExecutionException.class).cause()
                    .isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED); assertThat(e.getCode()).isEqualTo("UNAUTHORIZED"); });
            assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 같은_회원의_다른_트랜잭션이_users_행을_잡고_있으면_연결_저장과_해제는_기다린다() throws Exception {
        long owner = user();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(3);
        try {
            Future<?> holder = holdOpen(executor, ready, release, () -> userLock.lock(owner));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<SaveOutcome> connect = executor.submit(() -> connections.connect(owner, account(900_002)));
            Future<?> disconnect = executor.submit(() -> connections.disconnect(owner));
            assertBlocked(connect);
            assertBlocked(disconnect);
            release.countDown();
            holder.get(5, TimeUnit.SECONDS);
            connect.get(5, TimeUnit.SECONDS);
            disconnect.get(5, TimeUnit.SECONDS);
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 서로_다른_두_회원이_같은_GitHub_계정을_동시에_연결하면_한쪽만_되고_다른_쪽은_ACCOUNT_IN_USE다() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 25; round++) {
                long first = user();
                long second = user();
                GithubAccount shared = account(910_000L + round);
                var barrier = new CyclicBarrier(2);
                Future<SaveOutcome> f1 = executor.submit(() -> { barrier.await(5, TimeUnit.SECONDS); return connections.connect(first, shared); });
                Future<SaveOutcome> f2 = executor.submit(() -> { barrier.await(5, TimeUnit.SECONDS); return connections.connect(second, shared); });
                List<SaveOutcome> outcomes = List.of(f1.get(10, TimeUnit.SECONDS), f2.get(10, TimeUnit.SECONDS));
                assertThat(outcomes).as("round " + round).containsExactlyInAnyOrder(SaveOutcome.CONNECTED, SaveOutcome.ACCOUNT_IN_USE);
                assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE provider_user_id=?", shared.providerUserId())).isEqualTo(1);
            }
        } finally { executor.shutdownNow(); }
    }

    @Test void 확인을_통과한_뒤_UNIQUE에_걸려도_500이_아니라_ACCOUNT_IN_USE로_돌려준다() {
        long winner = user();
        long loser = user();
        GithubAccount shared = account(920_001);
        assertThat(connections.connect(winner, shared)).isEqualTo(SaveOutcome.CONNECTED);
        // "아무도 안 쓴다"는 첫 확인만 속인다: 다른 회원이 막 커밋한 직후를 흉내 낸다. 두 번째 확인(UNIQUE 위반 뒤)은 진짜 DB 를 본다.
        AtomicInteger ownerChecks = new AtomicInteger();
        GithubConnectionMapper liar = (GithubConnectionMapper) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] { GithubConnectionMapper.class },
                (proxy, method, args) -> {
                    if (method.getName().equals("findOwnerOfAccount") && ownerChecks.getAndIncrement() == 0) return Optional.empty();
                    try { return method.invoke(mapper, args); } catch (java.lang.reflect.InvocationTargetException e) { throw e.getCause(); }
                });
        GithubConnectionService service = new GithubConnectionService(liar, userLock);
        TransactionTemplate readCommitted = new TransactionTemplate(tx.getTransactionManager());
        readCommitted.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        SaveOutcome outcome = readCommitted.execute(status -> service.connect(loser, shared));
        assertThat(outcome).isEqualTo(SaveOutcome.ACCOUNT_IN_USE);
        assertThat(ownerChecks.get()).as("UNIQUE 위반 뒤 다시 확인했다").isEqualTo(2);
        assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE provider_user_id=?", shared.providerUserId())).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", loser)).isZero();
    }

    @Test void 같은_회원이_서로_다른_계정을_동시에_연결해도_하나만_저장된다() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        try {
            for (int round = 0; round < 25; round++) {
                long owner = user();
                var barrier = new CyclicBarrier(2);
                long base = 930_000L + round * 2L;
                Future<SaveOutcome> f1 = executor.submit(() -> { barrier.await(5, TimeUnit.SECONDS); return connections.connect(owner, account(base)); });
                Future<SaveOutcome> f2 = executor.submit(() -> { barrier.await(5, TimeUnit.SECONDS); return connections.connect(owner, account(base + 1)); });
                List<SaveOutcome> outcomes = new ArrayList<>(List.of(f1.get(10, TimeUnit.SECONDS), f2.get(10, TimeUnit.SECONDS)));
                assertThat(outcomes).as("round " + round).containsExactlyInAnyOrder(SaveOutcome.CONNECTED, SaveOutcome.ALREADY_CONNECTED);
                assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", owner)).isEqualTo(1);
            }
        } finally { executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_회원의_연결_해제는_탈퇴가_끝난_뒤_401로_실패한다() throws Exception {
        long owner = user();
        connections.connect(owner, account(900_010));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> disconnect = executor.submit(() -> connections.disconnect(owner));
            assertBlocked(disconnect);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThatThrownBy(() -> disconnect.get(5, TimeUnit.SECONDS)).isInstanceOf(ExecutionException.class).cause()
                    .isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED); assertThat(e.getCode()).isEqualTo("UNAUTHORIZED"); });
            assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 연결_저장이_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_오류_없이_끝나고_연결이_남지_않는다() throws Exception {
        long owner = user();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> connect = holdOpen(executor, ready, release, () -> connections.connect(owner, account(900_011)));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal);
            release.countDown();
            connect.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", owner)).isZero();
            // 같은 GitHub 계정은 탈퇴로 풀려 다른 회원이 바로 연결할 수 있다.
            long other = user();
            connections.connect(other, account(900_011));
            assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", other)).isEqualTo(1);
        } finally { release.countDown(); executor.shutdownNow(); }
    }

}
