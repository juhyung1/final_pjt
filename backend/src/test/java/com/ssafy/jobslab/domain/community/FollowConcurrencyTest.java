package com.ssafy.jobslab.domain.community;

import static org.assertj.core.api.Assertions.*;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.global.error.ApiException;

/** 실제로 커밋되는 트랜잭션 두 개를 겹쳐 팔로우와 탈퇴의 경합을 재현한다 (WithdrawalConcurrencyTest와 같은 방식). */
@SpringBootTest
@ActiveProfiles("test")
class FollowConcurrencyTest {
    @Autowired JdbcTemplate db;
    @Autowired FollowController follows;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user(String login) {
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    static Authentication auth(String login) { return UsernamePasswordAuthenticationToken.authenticated(login, null, List.of()); }

    @Test void 탈퇴_처리_중인_요청자의_팔로우는_탈퇴가_끝난_뒤_401로_실패한다() throws Exception {
        String login = "follow-race-" + UUID.randomUUID();
        long me = user(login);
        long target = user("follow-race-target-" + UUID.randomUUID());
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            // 탈퇴 트랜잭션: follow 행 삭제와 WITHDRAWN 변경까지 마치고 커밋 직전에 멈춘다.
            Future<?> withdrawal = executor.submit(() -> tx.executeWithoutResult(s -> {
                withdrawals.withdraw(me, "password123");
                ready.countDown();
                try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
            }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 requireId(잠금 없는 읽기)는 ACTIVE를 보고 통과한다. 이후 요청자 행 잠금에서 기다려야 한다.
            Future<?> follow = executor.submit(() -> follows.follow(auth(login), target));
            assertThatThrownBy(() -> follow.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThatThrownBy(() -> follow.get(5, TimeUnit.SECONDS)).isInstanceOf(ExecutionException.class)
                    .cause().isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.UNAUTHORIZED));
            assertThat(db.queryForObject("SELECT COUNT(*) FROM follow WHERE follower_id=?", Integer.class, me)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 동시_맞팔로우는_교착_없이_둘_다_성공한다() throws Exception {
        String a = "follow-mutual-a-" + UUID.randomUUID(), b = "follow-mutual-b-" + UUID.randomUUID();
        long idA = user(a), idB = user(b);
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> ab = executor.submit(() -> { start.await(); return follows.follow(auth(a), idB); });
            Future<?> ba = executor.submit(() -> { start.await(); return follows.follow(auth(b), idA); });
            start.countDown();
            ab.get(5, TimeUnit.SECONDS);
            ba.get(5, TimeUnit.SECONDS);
            assertThat(db.queryForObject("SELECT COUNT(*) FROM follow WHERE (follower_id=? AND followee_id=?) OR (follower_id=? AND followee_id=?)",
                    Integer.class, idA, idB, idB, idA)).isEqualTo(2);
        } finally { executor.shutdownNow(); }
    }
}
