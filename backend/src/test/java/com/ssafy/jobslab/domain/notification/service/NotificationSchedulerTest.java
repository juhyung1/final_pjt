package com.ssafy.jobslab.domain.notification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.TargetType;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.DeadlineSchedule;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;

/**
 * 마감 D-1 알림 스케줄러와 90일 지난 알림 삭제 (WD-01). 작업 메서드를 직접 부르고 "오늘"은 고정한 Clock 으로 정한다.
 * NotificationService.create 가 새 트랜잭션(REQUIRES_NEW)으로 저장하므로 이 클래스는 @Transactional 을 붙이지 않고 직접 커밋한 뒤 지운다.
 * 다른 테스트와 DB 를 공유하므로 일정은 다른 테스트가 쓰지 않는 먼 날짜(2031-03-15)로 만들고, 행은 이 클래스의 회원 id 로만 센다.
 */
@SpringBootTest
@ActiveProfiles("test")
class NotificationSchedulerTest {
    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    static final LocalDate TOMORROW = LocalDate.of(2031, 3, 15);
    /** 서울 2031-03-14 09:00. 이때 "내일"은 TOMORROW 다. */
    static final Clock DAY = Clock.fixed(TOMORROW.minusDays(1).atTime(9, 0).atZone(SEOUL).toInstant(), SEOUL);
    static final String PREFIX = "sched-";

    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    @Autowired NotificationMapper mapper;
    @Autowired NotificationService notifications;

    NotificationScheduler scheduler(Clock clock) { return new NotificationScheduler(mapper, notifications, clock); }

    @AfterEach void cleanUp() {
        String ids = "SELECT id FROM users WHERE login_id LIKE '" + PREFIX + "%'";
        db.update("DELETE FROM notification WHERE user_id IN (" + ids + ")");
        db.update("DELETE FROM user_schedule WHERE user_id IN (" + ids + ")");
        db.update("DELETE FROM job_posting WHERE title = '스케줄러 테스트 공고'");
        db.update("DELETE FROM users WHERE login_id LIKE '" + PREFIX + "%'");
    }

    private long user(String status) {
        String login = PREFIX + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname,status) VALUES (?,?,?,?,?)", login, encoder.encode("password123"), "name", "nick", status);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private long posting() {
        db.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body) VALUES ('MANUAL', '스케줄러 테스트 공고', '회사', 1, 'ANY', 'b')");
        return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
    }
    private long schedule(long userId, LocalDate date, Long postingId) {
        db.update("INSERT INTO user_schedule(user_id,posting_id,type,title,schedule_date) VALUES (?,?,'DEADLINE','서류 마감',?)", userId, postingId, date);
        return db.queryForObject("SELECT MAX(id) FROM user_schedule WHERE user_id=?", Long.class, userId);
    }
    private List<Map<String, Object>> received(long userId) {
        return db.queryForList("SELECT type,target_type,target_id,actor_id,dedupe_key FROM notification WHERE user_id=? ORDER BY id", userId);
    }
    private void oldNotification(long userId, LocalDateTime createdAt) {
        db.update("INSERT INTO notification(user_id,type,target_type,target_id,message,created_at) VALUES (?,'POST_COMMENT','POST',1,'m',?)", userId, createdAt);
    }

    // ---- 마감 D-1 ----

    @Test void 내일_날짜_일정에만_알림이_생기고_공고가_있으면_공고로_없으면_일정으로_간다() {
        long me = user("ACTIVE"), posting = posting();
        long withPosting = schedule(me, TOMORROW, posting);
        long withoutPosting = schedule(me, TOMORROW, null);
        schedule(me, TOMORROW.minusDays(1), null); // 오늘
        schedule(me, TOMORROW.plusDays(1), null);  // 모레

        int created = scheduler(DAY).sendDeadlineReminders();

        assertThat(created).isGreaterThanOrEqualTo(2);
        List<Map<String, Object>> rows = received(me);
        assertThat(rows).hasSize(2);
        assertThat(rows).allSatisfy(r -> assertThat(r).containsEntry("type", NotificationType.DEADLINE_D1.name()).containsEntry("actor_id", null));
        assertThat(rows.get(0)).containsEntry("target_type", "POSTING").containsEntry("target_id", posting)
                .containsEntry("dedupe_key", "DEADLINE_D1:" + withPosting + ":" + TOMORROW);
        assertThat(rows.get(1)).containsEntry("target_type", "SCHEDULE").containsEntry("target_id", withoutPosting)
                .containsEntry("dedupe_key", "DEADLINE_D1:" + withoutPosting + ":" + TOMORROW);
    }

    @Test void 다시_돌려도_중복_알림이_생기지_않는다() {
        long me = user("ACTIVE");
        schedule(me, TOMORROW, null);
        NotificationScheduler scheduler = scheduler(DAY);

        scheduler.sendDeadlineReminders();
        int again = scheduler.sendDeadlineReminders();

        assertThat(again).isZero();
        assertThat(received(me)).hasSize(1);
    }

    @Test void 일정_날짜를_옮기면_새_날짜에_다시_알린다() {
        long me = user("ACTIVE");
        long id = schedule(me, TOMORROW, null);
        scheduler(DAY).sendDeadlineReminders();

        db.update("UPDATE user_schedule SET schedule_date=? WHERE id=?", TOMORROW.plusDays(1), id);
        scheduler(Clock.fixed(DAY.instant().plusSeconds(24 * 3600), SEOUL)).sendDeadlineReminders();

        assertThat(received(me)).extracting(r -> r.get("dedupe_key"))
                .containsExactly("DEADLINE_D1:" + id + ":" + TOMORROW, "DEADLINE_D1:" + id + ":" + TOMORROW.plusDays(1));
    }

    @Test void 탈퇴한_회원의_일정에는_알림이_가지_않는다() {
        long gone = user("WITHDRAWN"), active = user("ACTIVE");
        schedule(gone, TOMORROW, null);
        schedule(active, TOMORROW, null);

        scheduler(DAY).sendDeadlineReminders();

        assertThat(received(gone)).isEmpty();
        assertThat(received(active)).hasSize(1);
    }

    @Test void 서울_날짜로_내일을_정한다() {
        // UTC 로는 아직 3월 13일 16:00 이지만 서울은 3월 14일 01:00 이다. 내일은 서울 기준 3월 15일이다.
        Clock lateNightSeoul = Clock.fixed(Instant.parse("2031-03-13T16:00:00Z"), SEOUL);
        long me = user("ACTIVE");
        schedule(me, TOMORROW, null);

        scheduler(lateNightSeoul).sendDeadlineReminders();

        assertThat(received(me)).hasSize(1);
    }

    @Test void 한_건이_실패해도_나머지_일정은_알린다() {
        NotificationMapper mockMapper = mock(NotificationMapper.class);
        NotificationService mockService = mock(NotificationService.class);
        when(mockMapper.findSchedulesOn(TOMORROW)).thenReturn(List.of(new DeadlineSchedule(1, 10, null), new DeadlineSchedule(2, 20, 5L)));
        doThrow(new IllegalStateException("db down")).when(mockService)
                .create(eq(10L), eq(NotificationType.DEADLINE_D1), any(), anyLong(), eq(null), any());
        when(mockService.create(eq(20L), eq(NotificationType.DEADLINE_D1), eq(TargetType.POSTING), eq(5L), eq(null), eq("DEADLINE_D1:2:" + TOMORROW))).thenReturn(true);

        int created = new NotificationScheduler(mockMapper, mockService, DAY).sendDeadlineReminders();

        assertThat(created).isEqualTo(1);
        verify(mockService, times(2)).create(anyLong(), any(), any(), anyLong(), any(), any());
    }

    // ---- 90일 지난 알림 삭제 ----

    @Test void 구십일이_지난_알림만_지운다() {
        long me = user("ACTIVE");
        Clock now = Clock.system(SEOUL);
        LocalDateTime t = LocalDateTime.now(now);
        oldNotification(me, t.minusDays(91));
        oldNotification(me, t.minusDays(120));
        oldNotification(me, t.minusDays(89));
        oldNotification(me, t);

        int deleted = scheduler(now).deleteExpiredNotifications();

        assertThat(deleted).isGreaterThanOrEqualTo(2);
        assertThat(db.queryForList("SELECT created_at FROM notification WHERE user_id=?", LocalDateTime.class, me)).hasSize(2)
                .allSatisfy(created -> assertThat(created).isAfter(t.minusDays(90)));
    }

    @Test void 한_번에_지우는_건수를_넘어도_모두_지운다() {
        long me = user("ACTIVE");
        Clock now = Clock.system(SEOUL);
        LocalDateTime old = LocalDateTime.now(now).minusDays(100);
        int count = NotificationScheduler.DELETE_BATCH_SIZE * 2 + 1;
        db.batchUpdate("INSERT INTO notification(user_id,type,target_type,target_id,message,created_at) VALUES (?,'POST_COMMENT','POST',1,'m',?)",
                java.util.stream.IntStream.range(0, count).mapToObj(i -> new Object[] { me, old }).toList());

        int deleted = scheduler(now).deleteExpiredNotifications();

        assertThat(deleted).isGreaterThanOrEqualTo(count);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=?", Integer.class, me)).isZero();
    }
}
