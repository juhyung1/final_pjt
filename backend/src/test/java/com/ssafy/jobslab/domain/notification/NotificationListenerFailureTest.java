package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.transaction.support.TransactionTemplate;
import com.ssafy.jobslab.domain.experience.ExperienceService;
import com.ssafy.jobslab.domain.notification.event.FeedbackCreatedEvent;
import com.ssafy.jobslab.domain.notification.event.TeamJoinedEvent;
import com.ssafy.jobslab.domain.notification.service.NotificationService;

/**
 * 알림 저장이 실패해도 원래 기능은 그대로 커밋되고, 예외가 호출한 쪽까지 올라가지 않는지 본다 (WD-01).
 * NotificationService 를 spy 로 바꾸므로 컨텍스트(H2 DB)가 다른 테스트와 따로 뜬다. @Transactional 은 붙이지 않는다.
 */
@SpringBootTest
@ActiveProfiles("test")
class NotificationListenerFailureTest {
    @Autowired JdbcTemplate db;
    @Autowired ApplicationEventPublisher events;
    @Autowired TransactionTemplate tx;
    @Autowired ExperienceService experiences;
    @Autowired PasswordEncoder encoder;
    @MockitoSpyBean NotificationService notifications;

    private long user(String prefix) {
        String login = prefix + "-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nickname");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private int received(long userId) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=?", Integer.class, userId);
    }

    @Test void 알림_저장이_실패해도_같은_트랜잭션의_원래_변경은_커밋되고_예외가_나오지_않는다() {
        long owner = user("nf-owner"), author = user("nf-author");
        long exp = experiences.create(owner, new ExperienceService.Request(LocalDate.now(), "SELF", "failure test", null, List.of(new ExperienceService.TagInput(1L, 1))));
        doThrow(new IllegalStateException("알림 저장 실패")).when(notifications).create(anyLong(), any(), any(), anyLong(), any(), any(), any());

        assertThatCode(() -> tx.executeWithoutResult(status -> {
            db.update("UPDATE users SET nickname='바뀐닉네임' WHERE id=?", author);
            events.publishEvent(new FeedbackCreatedEvent(1L, exp, author));
        })).doesNotThrowAnyException();

        assertThat(db.queryForObject("SELECT nickname FROM users WHERE id=?", String.class, author)).isEqualTo("바뀐닉네임");
        assertThat(received(owner)).isZero();
        verify(notifications).create(eq(owner), eq(NotificationType.TEAM_FEEDBACK), eq(TargetType.EXPERIENCE), eq(exp), eq(author), isNull(), any());
    }

    @Test void 한_명에게_저장이_실패해도_다른_팀원에게는_계속_보낸다() {
        long a = user("nf-team-a"), b = user("nf-team-b"), joiner = user("nf-team-join");
        String code = UUID.randomUUID().toString().substring(0, 8);
        db.update("INSERT INTO team(name,invite_code,created_by) VALUES ('실패팀',?,?)", code, a);
        long teamId = db.queryForObject("SELECT id FROM team WHERE invite_code=?", Long.class, code);
        for (long member : new long[] {a, b, joiner}) db.update("INSERT INTO team_member(team_id,user_id) VALUES (?,?)", teamId, member);
        doThrow(new IllegalStateException("한 명 실패")).when(notifications).create(eq(a), any(), any(), anyLong(), any(), any(), any());

        assertThatCode(() -> tx.executeWithoutResult(status -> events.publishEvent(new TeamJoinedEvent(teamId, joiner))))
                .doesNotThrowAnyException();

        assertThat(received(a)).isZero();
        assertThat(received(b)).isEqualTo(1);
    }
}
