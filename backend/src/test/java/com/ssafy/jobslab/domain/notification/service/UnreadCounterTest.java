package com.ssafy.jobslab.domain.notification.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * UnreadCounter 는 호출한 쪽 트랜잭션과 따로 새 트랜잭션·새 연결로 센다 (WD-01, Codex 지적: 커밋 뒤 콜백의 낡은 스냅샷).
 * 호출한 쪽이 읽음 처리를 아직 커밋하지 않았다면 그 변경은 안 보여야 하고(별도 연결),
 * 다른 곳에서 이미 커밋된 값은 보여야 한다. 클래스에 @Transactional 을 붙이지 않고 직접 커밋한다.
 * 운영 MySQL 의 REPEATABLE READ 스냅샷 자체는 H2 로 재현할 수 없어, 여기서는 "새 트랜잭션으로 센다"는 구조를 고정한다.
 */
@SpringBootTest @ActiveProfiles("test")
class UnreadCounterTest {

    @Autowired UnreadCounter counter;
    @Autowired JdbcTemplate db;
    @Autowired TransactionTemplate tx;

    long newUser() {
        String login = "uc-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, "x", "name", "닉네임");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    void insertUnread(long userId, int n) {
        for (int i = 0; i < n; i++) {
            db.update("INSERT INTO notification(user_id,type,target_type,target_id,message) VALUES (?,?,?,?,?)",
                    userId, "FOLLOWED", "USER", 100 + i, "msg");
        }
    }

    /** 이 클래스는 @Transactional 이 아니라 직접 커밋하므로, 만든 회원·알림을 지운다. 회원 수를 세는 다른 테스트(AdminUserApiTest 등)를 깨지 않게 한다. */
    @AfterEach void cleanUp() {
        String ids = "SELECT id FROM users WHERE login_id LIKE 'uc-%'";
        db.update("DELETE FROM notification WHERE user_id IN (" + ids + ") OR actor_id IN (" + ids + ")");
        db.update("DELETE FROM users WHERE login_id LIKE 'uc-%'");
    }

    @Test void 커밋된_안_읽은_알림_수를_센다() {
        long user = newUser();
        insertUnread(user, 3);

        assertThat(counter.count(user)).isEqualTo(3);
        assertThat(counter.count(newUser())).isZero();
    }

    @Test void 호출한_쪽의_커밋_안_된_변경은_별도_트랜잭션이라_보지_않는다() {
        long user = newUser();
        insertUnread(user, 2);

        int seenInside = tx.execute(status -> {
            db.update("UPDATE notification SET read_at = NOW() WHERE user_id = ?", user); // 아직 커밋 전
            return counter.count(user);
        });

        assertThat(seenInside).isEqualTo(2); // 새 트랜잭션은 커밋 전 변경을 못 본다
        assertThat(counter.count(user)).isZero(); // 커밋 뒤에는 보인다
    }
}
