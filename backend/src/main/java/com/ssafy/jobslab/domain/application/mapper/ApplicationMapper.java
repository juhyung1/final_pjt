package com.ssafy.jobslab.domain.application.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationRow;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.LiveCopy;

/**
 * 지원 상태 application (JL19). 쿼리는 resources/mapper/application/ApplicationMapper.xml 에 있다.
 * "lock" 으로 시작하는 메서드는 FOR UPDATE 잠금 읽기다. 잠그는 순서는 ApplicationService 머리말을 따른다.
 * job_posting 은 읽기만 하고 바꾸지 않는다.
 */
@Mapper
public interface ApplicationMapper {

	/** 공고가 있는지(잠그지 않는 읽기). */
	boolean postingExists(@Param("postingId") long postingId);

	/** 내 지원 상태 행을 잠그고 id 를 읽는다. 없으면 빈 값. */
	Optional<Long> lockApplication(@Param("userId") long userId, @Param("postingId") long postingId);

	void insertApplication(@Param("userId") long userId, @Param("postingId") long postingId, @Param("status") String status,
			@Param("memo") String memo, @Param("appliedAt") LocalDateTime appliedAt, @Param("now") LocalDateTime now);

	int updateApplication(@Param("id") long id, @Param("userId") long userId, @Param("status") String status,
			@Param("memo") String memo, @Param("appliedAt") LocalDateTime appliedAt, @Param("now") LocalDateTime now);

	/** 없어도 0 을 돌려줄 뿐이다. */
	int deleteApplication(@Param("userId") long userId, @Param("postingId") long postingId);

	Optional<ApplicationRow> findByPosting(@Param("userId") long userId, @Param("postingId") long postingId);

	/** 수정이 최근인 순서. status 가 null 이면 거르지 않는다. */
	List<ApplicationRow> findPage(@Param("userId") long userId, @Param("status") String status, @Param("offset") int offset,
			@Param("limit") int limit);

	long countByUser(@Param("userId") long userId, @Param("status") String status);

	// ---- 실시간 공공기관 공고의 지원 상태 (live_application, 12/22) ----

	List<ApplicationRow> findPageWithLive(@Param("userId") long userId, @Param("status") String status,
			@Param("offset") int offset, @Param("limit") int limit);

	long countLiveByUser(@Param("userId") long userId, @Param("status") String status);

	Optional<ApplicationRow> findByLivePosting(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

	Optional<Long> lockLiveApplication(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

	/** 관심 공고로 저장해 둔 사본. 목록에서 빠진 공고에 지원 상태를 처음 남길 때 쓴다. */
	Optional<LiveCopy> findScrapCopy(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

	void insertLiveApplication(@Param("userId") long userId, @Param("livePostingId") long livePostingId,
			@Param("copy") LiveCopy copy, @Param("status") String status, @Param("memo") String memo,
			@Param("appliedAt") LocalDateTime appliedAt, @Param("now") LocalDateTime now);

	void updateLiveApplication(@Param("id") long id, @Param("userId") long userId, @Param("status") String status,
			@Param("memo") String memo, @Param("appliedAt") LocalDateTime appliedAt, @Param("now") LocalDateTime now);

	void deleteLiveApplication(@Param("userId") long userId, @Param("livePostingId") long livePostingId);

}
