package com.ssafy.jobslab.domain.schedule.mapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.PostingDeadline;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleRow;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleWrite;

/**
 * 내 일정 user_schedule (JL20). 쿼리는 resources/mapper/schedule/ScheduleMapper.xml 에 있다.
 * "lock" 으로 시작하는 메서드는 FOR UPDATE 잠금 읽기다. 잠그는 순서는 ScheduleService 머리말을 따른다.
 * job_posting 은 읽기만 하고 바꾸지 않는다.
 */
@Mapper
public interface ScheduleMapper {

	/** 공고가 있는지(잠그지 않는 읽기). */
	boolean postingExists(@Param("postingId") long postingId);

	/** 내 일정 행을 잠그고 id 를 읽는다. 없거나 남의 것이면 빈 값. */
	Optional<Long> lockSchedule(@Param("id") long id, @Param("userId") long userId);

	long countByUser(@Param("userId") long userId);

	/** 이 회원이 이 공고에 가진 마감(DEADLINE) 일정 수. 직접 만든 것도 센다. */
	long countDeadlines(@Param("userId") long userId, @Param("postingId") long postingId);

	/** 스크랩이 만든 마감 일정(source='SCRAP')을 넣는다. */
	void insertScrapDeadline(@Param("userId") long userId, @Param("postingId") long postingId, @Param("title") String title,
			@Param("scheduleDate") LocalDate scheduleDate, @Param("now") LocalDateTime now);

	/** 스크랩이 만든 마감 일정(source='SCRAP')만 지운다. 직접 만든 일정은 source 가 NULL 이라 남는다. */
	int deleteScrapDeadline(@Param("userId") long userId, @Param("postingId") long postingId);

	/** 이 공고를 저장한 회원의 users 행을 id 순서로 잠그고(FOR UPDATE) id 를 읽는다. */
	List<Long> lockSavers(@Param("postingId") long postingId);

	/** 공고의 지금 회사·제목·마감일(잠그지 않는 읽기). */
	Optional<PostingDeadline> findPostingDeadline(@Param("postingId") long postingId);

	/** userIds(잠근 회원)가 가진 이 공고의 자동 마감 일정(source='SCRAP')을 지운다. */
	void deleteScrapDeadlinesByPosting(@Param("postingId") long postingId, @Param("userIds") List<Long> userIds);

	/** userIds(잠근 회원)가 가진 이 공고의 자동 마감 일정(source='SCRAP')의 제목·날짜를 바꾼다. */
	void updateScrapDeadlines(@Param("postingId") long postingId, @Param("userIds") List<Long> userIds, @Param("title") String title,
			@Param("scheduleDate") LocalDate scheduleDate, @Param("now") LocalDateTime now);

	/** userIds(잠근 회원) 중 아직 이 공고를 저장하고 있고 마감 일정이 없고 한도(max) 아래인 회원에게 자동 마감 일정을 한 번에 넣는다. */
	void insertMissingScrapDeadlines(@Param("postingId") long postingId, @Param("userIds") List<Long> userIds, @Param("title") String title,
			@Param("scheduleDate") LocalDate scheduleDate, @Param("max") int max, @Param("now") LocalDateTime now);

	void insertSchedule(ScheduleWrite write);

	/** 내 행이 아니면 0 을 돌려줄 뿐이다. */
	int updateSchedule(@Param("id") long id, @Param("userId") long userId, @Param("postingId") Long postingId,
			@Param("type") String type, @Param("title") String title, @Param("scheduleDate") LocalDate scheduleDate,
			@Param("scheduleTime") LocalTime scheduleTime, @Param("memo") String memo, @Param("now") LocalDateTime now);

	/** 내 행이 아니거나 없으면 0. */
	int deleteSchedule(@Param("id") long id, @Param("userId") long userId);

	Optional<ScheduleRow> findOne(@Param("id") long id, @Param("userId") long userId);

	/** from·to 를 모두 포함한 내 일정. 날짜, 시각(미정이 먼저), id 순서. */
	List<ScheduleRow> findRange(@Param("userId") long userId, @Param("from") LocalDate from, @Param("to") LocalDate to);

	/** 내 관심 공고나 지원 상태에 있는 실시간 공공기관 공고인지. */
	boolean ownsLivePosting(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

}
