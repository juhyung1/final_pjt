package com.ssafy.jobslab.domain.schedule;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.ssafy.jobslab.domain.posting.event.PostingDeadlineInfoChangedEvent;
import com.ssafy.jobslab.domain.schedule.service.ScheduleService;

/**
 * 공고 수정이 커밋된 뒤 관심 공고의 자동 마감 일정을 맞춘다(WT-07). 수정과 다른 트랜잭션이라 공고 행을 쥔 채 회원 행을 기다리지 않는다.
 * 실패해도 이미 저장된 공고 수정의 응답은 성공으로 두고 오류를 남긴다(알림 리스너와 같은 방식).
 */
@Component
public class ScrapDeadlineSyncListener {

	private static final Logger log = LoggerFactory.getLogger(ScrapDeadlineSyncListener.class);

	private final ScheduleService schedules;

	public ScrapDeadlineSyncListener(ScheduleService schedules) {
		this.schedules = schedules;
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(PostingDeadlineInfoChangedEvent event) {
		try {
			schedules.syncScrapDeadlines(event.postingId(), event.oldExpiresAt());
		} catch (RuntimeException e) {
			log.error("관심 공고 일정 맞추기 실패 postingId={} oldExpiresAt={}. 공고를 상시 채용으로 저장한 뒤 마감일을 다시 저장하면 다시 맞춘다.",
					event.postingId(), event.oldExpiresAt(), e);
		}
	}
}
