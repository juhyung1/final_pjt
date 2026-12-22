package com.ssafy.jobslab.domain.schedule.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos;
import com.ssafy.jobslab.domain.schedule.mapper.LiveDeadlineMapper;
import com.ssafy.jobslab.domain.schedule.mapper.ScheduleMapper;

/**
 * 실시간 공공기관 공고를 관심 저장하면 마감일을 내 일정에 넣는다.
 * 규칙은 등록 공고({@link ScheduleService#addScrapDeadline})와 같다. 그쪽 규칙을 바꾸면 여기도 함께 바꾼다.
 * 저장과 같은 트랜잭션에 합류하고 회원 잠금은 저장 쪽이 이미 잡았다.
 */
@Service
@Transactional
public class LiveScrapDeadlineService {

	private final LiveDeadlineMapper mapper;
	private final ScheduleMapper schedules;
	private final Clock clock;

	@Autowired
	public LiveScrapDeadlineService(LiveDeadlineMapper mapper, ScheduleMapper schedules) {
		this(mapper, schedules, Clock.system(ScheduleService.SEOUL));
	}

	/** 테스트에서 오늘 날짜를 고정하려고 Clock 을 받는다. */
	LiveScrapDeadlineService(LiveDeadlineMapper mapper, ScheduleMapper schedules, Clock clock) {
		this.mapper = mapper;
		this.schedules = schedules;
		this.clock = clock;
	}

	/**
	 * 마감일이 없거나(상시채용) 지났거나 일정 날짜 범위 밖이거나, 같은 공고의 마감 일정이 이미 있거나, 일정이 회원당 한도면 넣지 않는다.
	 *
	 * @return 새로 넣었으면 true
	 */
	public boolean add(long userId, long livePostingId, String company, String postingTitle, LocalDate expiresAt) {
		LocalDate today = LocalDate.now(clock);
		if (expiresAt == null || expiresAt.isBefore(today) || expiresAt.isBefore(ScheduleDtos.DATE_MIN)
				|| expiresAt.isAfter(ScheduleDtos.DATE_MAX)) {
			return false;
		}
		if (mapper.countDeadlines(userId, livePostingId) > 0 || schedules.countByUser(userId) >= ScheduleDtos.MAX_PER_USER) {
			return false;
		}
		String base = company + " " + postingTitle;
		String title = (base.length() > 95 ? base.substring(0, 95) : base) + " 마감";
		mapper.insertDeadline(userId, livePostingId, title, expiresAt, LocalDateTime.now(clock));
		return true;
	}

	/** 저장을 풀 때 그 공고의 자동 마감 일정(source='SCRAP')만 지운다. */
	public void remove(long userId, long livePostingId) {
		mapper.deleteDeadline(userId, livePostingId);
	}

}
