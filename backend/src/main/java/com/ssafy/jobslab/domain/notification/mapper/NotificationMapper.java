package com.ssafy.jobslab.domain.notification.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.FeedbackRef;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationInsert;

/**
 * 알림 저장과 받는 사람 찾기 (WD-01). 쿼리는 resources/mapper/notification/NotificationMapper.xml 에 있다.
 * find* 는 이벤트 리스너가 "누구에게 보낼지" 정하는 읽기다. 대상이 이미 지워졌으면 빈 값이다.
 */
@Mapper
public interface NotificationMapper {

	/** 경험 주인 id. */
	Optional<Long> findExperienceOwner(long experienceId);

	/** 피드백 작성자와 그 피드백의 경험 id. */
	Optional<FeedbackRef> findFeedbackAuthorAndExperience(long feedbackId);

	/** 이 팀의 팀원 중 excludeUserId 를 뺀 회원 id. user_id 순. */
	List<Long> findOtherTeamMemberIds(@Param("teamId") long teamId, @Param("excludeUserId") long excludeUserId);

	/** 글 작성자 id. */
	Optional<Long> findPostAuthor(long postId);

	/** AI 작업 주인 id. */
	Optional<Long> findAiJobOwner(long jobId);

	/**
	 * 활동 중인 회원 행을 FOR UPDATE 로 잠그고 id 를 돌려준다. 없거나 탈퇴했으면 빈 값.
	 * 탈퇴(WithdrawalService)와 같은 users 행 잠금이다.
	 */
	Optional<Long> lockActiveUser(long userId);

	void insert(NotificationInsert row);
}
