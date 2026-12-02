package com.ssafy.jobslab.domain.community;

import static org.assertj.core.api.Assertions.*;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 운영 MySQL 기본값과 같은 REPEATABLE READ로 연결을 열어, 잠금을 기다린 팔로우 응답의 수가 옛 스냅샷으로 읽히지 않는지 본다.
 * H2 기본값(READ COMMITTED)으로는 이 차이가 드러나지 않아 이 클래스만 격리 수준을 바꾼다.
 */
@SpringBootTest(properties = "spring.datasource.hikari.transaction-isolation=TRANSACTION_REPEATABLE_READ")
@ActiveProfiles("test")
class FollowCountSnapshotTest {
    @Autowired JdbcTemplate db;
    @Autowired FollowController follows;
    @Autowired TransactionTemplate tx;

    long user(String login) {
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,'x','name','nick')", login);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    @Test void 잠금을_기다린_팔로우도_응답에_최신_팔로워_수를_준다() throws Exception {
        String a = "snap-a-" + UUID.randomUUID(), b = "snap-b-" + UUID.randomUUID();
        user(a); user(b);
        long target = user("snap-target-" + UUID.randomUUID());
        var aInserted = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            // A의 팔로우를 바깥 트랜잭션 안에서 실행하고 커밋 직전에 멈춘다. 대상 행 잠금은 A가 쥐고 있다.
            Future<?> first = executor.submit(() -> tx.executeWithoutResult(s -> {
                follows.follow(UsernamePasswordAuthenticationToken.authenticated(a, null, List.of()), target);
                aInserted.countDown();
                try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
                catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
            }));
            assertThat(aInserted.await(5, TimeUnit.SECONDS)).isTrue();
            // B는 requireId(첫 읽기)를 마친 뒤 대상 행 잠금에서 기다린다.
            Future<FollowController.FollowStatus> second = executor.submit(
                    () -> follows.follow(UsernamePasswordAuthenticationToken.authenticated(b, null, List.of()), target).getBody());
            assertThatThrownBy(() -> second.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            first.get(5, TimeUnit.SECONDS);
            assertThat(second.get(5, TimeUnit.SECONDS).followerCount()).isEqualTo(2);
        } finally { release.countDown(); executor.shutdownNow(); }
    }
}
