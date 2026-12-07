package com.ssafy.jobslab.domain.notification.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.TargetType;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.DeadlineSchedule;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;

/**
 * 하루에 한 번 도는 알림 작업 두 개 (WD-01). 시각은 모두 서울 기준이다.
 * <ul>
 * <li>마감 D-1: 내일 날짜의 일정(user_schedule.schedule_date)마다 {@code DEADLINE_D1} 알림을 만든다.</li>
 * <li>보관 기간: 만든 지 {@value #RETENTION_DAYS}일이 지난 알림을 지운다.</li>
 * </ul>
 * 서버가 여러 대이거나 같은 날 다시 돌아도 안전하다. 알림은 dedupe_key 로 한 번만 저장되고(NotificationService.create),
 * 삭제는 같은 조건을 다시 실행해도 결과가 같다. 도는 여부는 {@code app.scheduling.enabled} 로 끈다(SchedulingConfig).
 */
@Component
public class NotificationScheduler {

	private static final Logger log = LoggerFactory.getLogger(NotificationScheduler.class);
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	static final int RETENTION_DAYS = 90;
	/** 한 번의 DELETE 로 지우는 최대 건수. 오래 쌓였어도 테이블을 오래 잠그지 않게 나눠 지운다. */
	static final int DELETE_BATCH_SIZE = 1000;

	private final NotificationMapper mapper;
	private final NotificationService notifications;
	private final Clock clock;

	@Autowired
	public NotificationScheduler(NotificationMapper mapper, NotificationService notifications) {
		this(mapper, notifications, Clock.system(SEOUL));
	}

	/** 테스트에서 "오늘"을 고정하려고 Clock 을 받는다. */
	NotificationScheduler(NotificationMapper mapper, NotificationService notifications, Clock clock) {
		this.mapper = mapper;
		this.notifications = notifications;
		this.clock = clock;
	}

	/** 매일 오전 9시. 내일 일정마다 알림을 만들고 이번에 새로 저장한 건수를 돌려준다. */
	@Scheduled(cron = "0 0 9 * * *", zone = "Asia/Seoul")
	public int sendDeadlineReminders() {
		LocalDate tomorrow = LocalDate.now(clock).plusDays(1);
		int created = 0;
		for (DeadlineSchedule schedule : mapper.findSchedulesOn(tomorrow)) {
			try {
				if (notify(schedule, tomorrow)) {
					created++;
				}
			} catch (RuntimeException e) {
				// 한 건이 실패해도 나머지는 계속 보낸다. 다음 실행에서 dedupe_key 덕에 빠진 것만 채워진다.
				log.warn("마감 D-1 알림 생성 실패 scheduleId={}", schedule.scheduleId(), e);
			}
		}
		log.info("마감 D-1 알림 {}건 생성 (일정 날짜 {})", created, tomorrow);
		return created;
	}

	/** 매일 새벽 3시 30분. 보관 기간이 지난 알림을 나눠서 지우고 지운 건수를 돌려준다. */
	@Scheduled(cron = "0 30 3 * * *", zone = "Asia/Seoul")
	public int deleteExpiredNotifications() {
		LocalDateTime cutoff = LocalDateTime.now(clock).minusDays(RETENTION_DAYS);
		int total = 0;
		int deleted;
		do {
			deleted = mapper.deleteCreatedBefore(cutoff, DELETE_BATCH_SIZE);
			total += deleted;
		} while (deleted == DELETE_BATCH_SIZE);
		log.info("{}일 지난 알림 {}건 삭제 (기준 {})", RETENTION_DAYS, total, cutoff);
		return total;
	}

	/**
	 * 공고에 연결된 일정이면 공고(S-20)로, 아니면 일정(S-34)으로 이동하는 알림을 만든다.
	 * dedupe_key 는 일정 id + 일정 날짜다. 같은 일정은 하루에 한 번만 알리고, 날짜를 옮긴 일정은 새 날짜에 다시 알린다.
	 */
	private boolean notify(DeadlineSchedule schedule, LocalDate date) {
		TargetType targetType = schedule.postingId() != null ? TargetType.POSTING : TargetType.SCHEDULE;
		long targetId = schedule.postingId() != null ? schedule.postingId() : schedule.scheduleId();
		String dedupeKey = "DEADLINE_D1:" + schedule.scheduleId() + ":" + date;
		return notifications.create(schedule.userId(), NotificationType.DEADLINE_D1, targetType, targetId, null, dedupeKey);
	}
}
