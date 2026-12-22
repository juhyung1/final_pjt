package com.ssafy.jobslab.domain.schedule.mapper;

import java.time.LocalDate;
import java.time.LocalDateTime;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** 실시간 공공기관 공고의 마감 일정(user_schedule.live_posting_id). 쿼리는 resources/mapper/schedule/LiveDeadlineMapper.xml 에 있다. */
@Mapper
public interface LiveDeadlineMapper {

	/** 이 회원이 이 실시간 공고에 가진 마감(DEADLINE) 일정 수. 직접 고친 것도 센다. */
	long countDeadlines(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

	/** 관심 저장이 만든 마감 일정(source='SCRAP')을 넣는다. */
	void insertDeadline(@Param("userId") long userId, @Param("livePostingId") long livePostingId, @Param("title") String title,
			@Param("scheduleDate") LocalDate scheduleDate, @Param("now") LocalDateTime now);

	/** 관심 저장이 만든 마감 일정만 지운다. 직접 고친 일정은 source 가 NULL 이라 남는다. */
	int deleteDeadline(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

}
