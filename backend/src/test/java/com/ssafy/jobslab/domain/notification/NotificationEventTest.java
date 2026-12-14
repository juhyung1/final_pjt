package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.experience.ExperienceService;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationInsert;
import com.ssafy.jobslab.domain.notification.event.AiJobFinishedEvent;
import com.ssafy.jobslab.domain.notification.event.FeedbackCreatedEvent;
import com.ssafy.jobslab.domain.notification.event.TeamJoinedEvent;
import com.ssafy.jobslab.domain.notification.event.UserFollowedEvent;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;
import com.ssafy.jobslab.domain.notification.service.NotificationService;

/**
 * 알림 기반(WD-01): 이벤트 → AFTER_COMMIT 리스너 → NotificationService 저장 흐름을 본다.
 * AFTER_COMMIT 리스너는 진짜 커밋이 있어야 실행되므로 이 클래스는 @Transactional 을 붙이지 않는다.
 * 이벤트는 TransactionTemplate 안에서 발행하고, 행은 매번 새로 만든 회원 id 로만 세어 다른 테스트와 섞이지 않게 한다.
 */
@SpringBootTest
@ActiveProfiles("test")
class NotificationEventTest {
    @Autowired JdbcTemplate db;
    @Autowired ApplicationEventPublisher events;
    @Autowired TransactionTemplate tx;
    @Autowired NotificationService notifications;
    @Autowired NotificationMapper mapper;
    @Autowired ExperienceService experiences;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;

    private long user(String prefix) {
        String login = prefix + "-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nickname");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private long experience(long userId) {
        return experiences.create(userId, new ExperienceService.Request(LocalDate.now(), "SELF", "notification test", null, List.of(new ExperienceService.TagInput(1L, 1))));
    }
    private long team(long creatorId, long... members) {
        String code = UUID.randomUUID().toString().substring(0, 8);
        db.update("INSERT INTO team(name,invite_code,created_by) VALUES ('알림팀',?,?)", code, creatorId);
        long teamId = db.queryForObject("SELECT id FROM team WHERE invite_code=?", Long.class, code);
        for (long member : members) db.update("INSERT INTO team_member(team_id,user_id) VALUES (?,?)", teamId, member);
        return teamId;
    }
    private long aiJob(long ownerId) {
        return aiJob(ownerId, "GAP");
    }
    private long aiJob(long ownerId, String feature) {
        String key = "notification-" + UUID.randomUUID();
        db.update("INSERT INTO ai_job(owner_id,feature,status,idempotency_key) VALUES (?,?,'RUNNING',?)", ownerId, feature, key);
        return db.queryForObject("SELECT id FROM ai_job WHERE idempotency_key=?", Long.class, key);
    }
    /** 트랜잭션 안에서 발행하고 커밋한다. 커밋 뒤에 AFTER_COMMIT 리스너가 돈다. */
    private void publishInTx(Object event) {
        tx.executeWithoutResult(status -> events.publishEvent(event));
    }
    private int received(long userId) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=?", Integer.class, userId);
    }
    private Map<String, Object> only(long userId) {
        return db.queryForMap("SELECT type,target_type,target_id,actor_id,message,dedupe_key FROM notification WHERE user_id=?", userId);
    }

    // ---- 1. 커밋되면 알림이 생긴다 ----

    @Test void 피드백_작성이_커밋되면_경험_주인에게_TEAM_FEEDBACK_알림이_한_건_생긴다() {
        long owner = user("nt-owner"), author = user("nt-author");
        long exp = experience(owner);

        publishInTx(new FeedbackCreatedEvent(1L, exp, author));

        assertThat(received(owner)).isEqualTo(1);
        var row = only(owner);
        assertThat(row.get("type")).isEqualTo("TEAM_FEEDBACK");
        assertThat(row.get("target_type")).isEqualTo("EXPERIENCE");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(exp);
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(author);
        assertThat(row.get("message")).isEqualTo("내 경험 'notification test'에 새 피드백이 도착했어요.");
        assertThat(row.get("dedupe_key")).isNull();
        assertThat(received(author)).isZero();
    }

    @Test void 팔로우가_커밋되면_팔로우_당한_사람에게_FOLLOWED_알림이_생긴다() {
        long follower = user("nt-follower"), followee = user("nt-followee");

        publishInTx(new UserFollowedEvent(follower, followee));

        assertThat(received(followee)).isEqualTo(1);
        var row = only(followee);
        assertThat(row.get("type")).isEqualTo("FOLLOWED");
        assertThat(row.get("target_type")).isEqualTo("USER");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(follower);
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(follower);
        assertThat(received(follower)).isZero();
    }

    @Test void 팀_합류가_커밋되면_합류한_본인을_뺀_팀원에게만_알림이_간다() {
        long a = user("nt-team-a"), b = user("nt-team-b"), joiner = user("nt-team-join");
        long teamId = team(a, a, b, joiner);

        publishInTx(new TeamJoinedEvent(teamId, joiner));

        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE type='TEAM_JOINED' AND target_id=?", Integer.class, teamId)).isEqualTo(2);
        assertThat(received(a)).isEqualTo(1);
        assertThat(received(b)).isEqualTo(1);
        assertThat(received(joiner)).isZero();
        assertThat(((Number) only(a).get("actor_id")).longValue()).isEqualTo(joiner);
    }

    @Test void AI_작업이_끝나면_성공_실패에_따라_주인에게_알림_종류가_달라진다() {
        long owner = user("nt-ai");
        long ok = aiJob(owner), failed = aiJob(owner);

        publishInTx(new AiJobFinishedEvent(ok, true));
        publishInTx(new AiJobFinishedEvent(failed, false));

        assertThat(db.queryForObject("SELECT type FROM notification WHERE user_id=? AND target_id=?", String.class, owner, ok)).isEqualTo("AI_JOB_SUCCEEDED");
        assertThat(db.queryForObject("SELECT type FROM notification WHERE user_id=? AND target_id=?", String.class, owner, failed)).isEqualTo("AI_JOB_FAILED");
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND actor_id IS NULL AND target_type='AI_JOB'", Integer.class, owner)).isEqualTo(2);
        // 알 수 없는 기능(여기서는 GAP)은 기능 이름 없는 기본 문장이다.
        assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=? AND target_id=?", String.class, owner, ok)).isEqualTo("AI 작업이 완료됐어요.");
        assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=? AND target_id=?", String.class, owner, failed)).isEqualTo("AI 작업이 실패했어요. 다시 시도해 주세요.");
    }

    @Test void AI_알림_문장에는_작업의_기능_이름이_들어간다() {
        long owner = user("nt-ai-name");
        long ok = aiJob(owner, "SKILL_TAG"), failed = aiJob(owner, "BRIEFING");

        publishInTx(new AiJobFinishedEvent(ok, true));
        publishInTx(new AiJobFinishedEvent(failed, false));

        assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=? AND target_id=?", String.class, owner, ok)).isEqualTo("역량 추천 결과가 준비됐어요.");
        assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=? AND target_id=?", String.class, owner, failed)).isEqualTo("직무 분석 브리핑 작업이 실패했어요. 다시 시도해 주세요.");
    }

    // ---- 2. 롤백되면 알림이 없다 ----

    @Test void 발행한_트랜잭션이_롤백되면_알림이_생기지_않는다() {
        long owner = user("nt-rb-owner"), author = user("nt-rb-author");
        long exp = experience(owner);

        tx.executeWithoutResult(status -> {
            events.publishEvent(new FeedbackCreatedEvent(1L, exp, author));
            status.setRollbackOnly();
        });
        assertThatThrownBy(() -> tx.executeWithoutResult(status -> {
            events.publishEvent(new UserFollowedEvent(author, owner));
            throw new IllegalStateException("원래 기능 실패");
        })).isInstanceOf(IllegalStateException.class);

        assertThat(received(owner)).isZero();
    }

    // [다시 시도]는 같은 작업을 다시 돌리므로 실패 이벤트가 같은 작업 id 로 또 온다. 안 읽은 실패 알림이 있으면 쌓지 않고 시각만 올린다.
    @Test void 같은_AI_작업이_다시_실패해도_안_읽은_실패_알림은_한_건이고_시각만_갱신된다() {
        long owner = user("nt-ai-retry");
        long job = aiJob(owner), other = aiJob(owner);

        publishInTx(new AiJobFinishedEvent(job, false));
        db.update("UPDATE notification SET created_at='2026-01-01 00:00:00' WHERE user_id=?", owner);
        // [다시 시도] 뒤 또 실패할 때마다 완료 시각이 달라진다(다른 시도).
        db.update("UPDATE ai_job SET updated_at = updated_at + INTERVAL '5' SECOND WHERE id=?", job);
        publishInTx(new AiJobFinishedEvent(job, false));
        db.update("UPDATE ai_job SET updated_at = updated_at + INTERVAL '5' SECOND WHERE id=?", job);
        publishInTx(new AiJobFinishedEvent(job, false));

        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND target_id=?", Integer.class, owner, job)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT created_at > '2026-01-02 00:00:00' FROM notification WHERE user_id=? AND target_id=?", Boolean.class, owner, job)).isTrue();

        // 다른 작업의 실패는 따로 쌓인다.
        publishInTx(new AiJobFinishedEvent(other, false));
        assertThat(received(owner)).isEqualTo(2);
    }

    @Test void 실패_알림을_읽은_뒤_또_실패하면_새_알림이_생긴다() {
        long owner = user("nt-ai-retry-read");
        long job = aiJob(owner);

        publishInTx(new AiJobFinishedEvent(job, false));
        db.update("UPDATE notification SET read_at=CURRENT_TIMESTAMP WHERE user_id=?", owner);
        // [다시 시도] 뒤 또 실패했다: 완료 시각이 달라져 다른 시도다(알림 키에 시각이 들어간다).
        db.update("UPDATE ai_job SET updated_at = updated_at + INTERVAL '5' SECOND WHERE id=?", job);
        publishInTx(new AiJobFinishedEvent(job, false));

        assertThat(received(owner)).isEqualTo(2);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND read_at IS NULL", Integer.class, owner)).isEqualTo(1);
    }

    // ---- 3. 트랜잭션 없이 발행 ----

    @Test void 트랜잭션_밖에서_발행하면_AI_작업_알림만_저장된다() {
        long owner = user("nt-notx-owner"), author = user("nt-notx-author");
        long exp = experience(owner);
        long job = aiJob(owner);

        // AiJobRunner.fail 처럼 트랜잭션이 없는 곳: fallbackExecution=true 라서 바로 실행된다.
        events.publishEvent(new AiJobFinishedEvent(job, false));
        // 다른 이벤트는 트랜잭션 안에서만 발행하기로 했다. 트랜잭션이 없으면 리스너가 돌지 않는다.
        events.publishEvent(new FeedbackCreatedEvent(1L, exp, author));

        assertThat(received(owner)).isEqualTo(1);
        assertThat(only(owner).get("type")).isEqualTo("AI_JOB_FAILED");
    }

    // ---- 5. 건너뛰는 경우 ----

    @Test void 내가_나에게_한_행동은_알림이_없다() {
        long owner = user("nt-self");
        long exp = experience(owner);

        publishInTx(new FeedbackCreatedEvent(1L, exp, owner));

        assertThat(received(owner)).isZero();
        assertThat(notifications.create(owner, NotificationType.FOLLOWED, TargetType.USER, owner, owner, null)).isFalse();
        assertThat(received(owner)).isZero();
    }

    @Test void 탈퇴한_회원에게는_알림을_저장하지_않는다() {
        long gone = user("nt-gone"), actor = user("nt-gone-actor");
        db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", gone);

        assertThat(notifications.create(gone, NotificationType.FOLLOWED, TargetType.USER, actor, actor, null)).isFalse();
        publishInTx(new UserFollowedEvent(actor, gone));

        assertThat(received(gone)).isZero();
    }

    // ---- 6. dedupe_key ----

    @Test void 같은_dedupe_key_는_한_번만_저장되고_NULL_은_여러_번_허용된다() {
        long owner = user("nt-dedupe");
        String key = "test-dedupe-" + UUID.randomUUID();
        String message = NotificationMessages.of(NotificationType.DEADLINE_D1);

        // mapper 수준: UNIQUE 위반은 DuplicateKeyException 으로 바뀐다.
        mapper.insert(new NotificationInsert(owner, "DEADLINE_D1", "USER", owner, null, message, key));
        assertThatThrownBy(() -> mapper.insert(new NotificationInsert(owner, "DEADLINE_D1", "USER", owner, null, message, key)))
                .isInstanceOf(DuplicateKeyException.class);
        assertThat(received(owner)).isEqualTo(1);

        // 서비스 수준: 처음은 true, 같은 키로 다시 부르면 false 이고 행은 늘지 않는다.
        String key2 = "test-dedupe-" + UUID.randomUUID();
        assertThat(notifications.create(owner, NotificationType.DEADLINE_D1, TargetType.USER, owner, null, key2)).isTrue();
        assertThat(notifications.create(owner, NotificationType.DEADLINE_D1, TargetType.USER, owner, null, key2)).isFalse();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE dedupe_key=?", Integer.class, key2)).isEqualTo(1);

        // dedupe_key 가 NULL 인 이벤트 알림은 몇 건이든 들어간다(UNIQUE 는 NULL 끼리 겹치지 않는다).
        assertThat(notifications.create(owner, NotificationType.AI_JOB_SUCCEEDED, TargetType.AI_JOB, 1L, null, null)).isTrue();
        assertThat(notifications.create(owner, NotificationType.AI_JOB_SUCCEEDED, TargetType.AI_JOB, 1L, null, null)).isTrue();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND dedupe_key IS NULL", Integer.class, owner)).isEqualTo(2);
    }

    // ---- 7. 탈퇴 ----

    @Test void 탈퇴하면_받은_알림만_지워지고_내가_행위자인_알림은_남는다() {
        long leaver = user("nt-leave"), other = user("nt-leave-other");
        assertThat(notifications.create(leaver, NotificationType.FOLLOWED, TargetType.USER, other, other, null)).isTrue();
        assertThat(notifications.create(leaver, NotificationType.AI_JOB_SUCCEEDED, TargetType.AI_JOB, 1L, null, null)).isTrue();
        assertThat(notifications.create(other, NotificationType.FOLLOWED, TargetType.USER, leaver, leaver, null)).isTrue();

        assertThatCode(() -> withdrawals.withdraw(leaver, "password123")).doesNotThrowAnyException();

        assertThat(received(leaver)).isZero();
        assertThat(received(other)).isEqualTo(1);
        // actor_id 는 탈퇴한 사람을 그대로 가리킨다. users 행은 지우지 않으므로 FK 가 깨지지 않는다.
        assertThat(((Number) only(other).get("actor_id")).longValue()).isEqualTo(leaver);
        assertThat(db.queryForObject("SELECT status FROM users WHERE id=?", String.class, leaver)).isEqualTo("WITHDRAWN");
    }
}
