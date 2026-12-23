package com.ssafy.jobslab.domain.notification.mapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.DeadlineSchedule;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.AiJobRef;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.FeedbackRef;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationInsert;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationItem;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.TeamInvitation;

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

	/** 경험 이름(제목, 없으면 한 일 앞부분). 알림 문장에 넣는다. */
	Optional<String> findExperienceTitle(long experienceId);

	/**
	 * 이 사람이 속한 팀에 그 경험이 지금 공유 중이면 1 이상. 경험 이름을 알림에 넣기 전에 받는 사람이 그 경험을 볼 수 있는지 확인한다
	 * (공유를 껐거나 팀을 나갔으면 0). 피드백 목록의 접근 규칙(FeedbackService.list)과 같다.
	 */
	int countExperienceSharedToUser(@Param("userId") long userId, @Param("experienceId") long experienceId);

	/** 팀 이름. 알림 문장에 넣는다. */
	Optional<String> findTeamName(long teamId);

	/** 이 팀의 팀원 중 excludeUserId 를 뺀 회원 id. user_id 순. */
	List<Long> findOtherTeamMemberIds(@Param("teamId") long teamId, @Param("excludeUserId") long excludeUserId);

	/** 글 작성자 id. */
	Optional<Long> findPostAuthor(long postId);

	/** 삭제되지 않은 댓글의 작성자(답글 알림 받는 사람). */
	Optional<Long> findActiveCommentAuthor(long commentId);

	/** AI 작업 주인 id와 기능. */
	Optional<AiJobRef> findAiJob(long jobId);

	/**
	 * 활동 중인 회원 행을 FOR UPDATE 로 잠그고 id 를 돌려준다. 없거나 탈퇴했으면 빈 값.
	 * 탈퇴(WithdrawalService)와 같은 users 행 잠금이다.
	 */
	Optional<Long> lockActiveUser(long userId);

	void insert(NotificationInsert row);

	/** 같은 대상의 안 읽은 같은 종류 알림의 시각(created_at)을 지금으로 갱신하고 갱신한 건수를 돌려준다. 읽은 알림은 건드리지 않는다. */
	int refreshUnread(@Param("userId") long userId, @Param("type") String type, @Param("targetType") String targetType,
			@Param("targetId") long targetId, @Param("dedupeKey") String dedupeKey);

	/** 읽음 상태로 저장한다. "화면이 이미 결과를 봤다"는 신호가 알림 생성보다 먼저 왔을 때 그 시도의 알림 자리를 미리 잡는다. */
	void insertRead(NotificationInsert row);

	/** 이 키의 알림이 있으면 1 이상. */
	int countByDedupeKey(String dedupeKey);

	/** 한 AI 작업의 안 읽은 같은 종류 알림을 모두 읽음 처리하고 바꾼 건수를 돌려준다(이전 시도의 알림 포함). */
	int markAiJobNoticesRead(@Param("userId") long userId, @Param("type") String type, @Param("jobId") long jobId);

	// ---- 조회·읽음 API (WD-01). 모든 쿼리에 user_id 조건이 있어 로그인한 본인 알림만 다룬다 ----

	/** 최신순(created_at, id 내림차순). unreadOnly 이면 안 읽은 것만. */
	List<NotificationItem> findPage(@Param("userId") long userId, @Param("unreadOnly") boolean unreadOnly,
			@Param("offset") int offset, @Param("limit") int limit);

	long countByUser(@Param("userId") long userId, @Param("unreadOnly") boolean unreadOnly);

	int countUnread(long userId);

	/** 본인 알림 한 건. 남의 것이거나 없으면 빈 값(둘을 구분하지 않는다). */
	Optional<NotificationItem> findItem(@Param("userId") long userId, @Param("id") long id);

	/** 안 읽은 본인 알림을 읽음 처리한다. 이미 읽었으면 0 을 돌려주고 read_at 을 덮어쓰지 않는다. */
	int markRead(@Param("userId") long userId, @Param("id") long id);

	/** 안 읽은 본인 알림 전부를 읽음 처리하고 바꾼 건수를 돌려준다. */
	int markAllRead(long userId);

	// ---- 스케줄러 (WD-01) ----

	/** schedule_date 가 date 인 일정 중 활동 중인 회원의 것. 한 번의 쿼리로 모두 읽는다. */
	List<DeadlineSchedule> findSchedulesOn(LocalDate date);

	/** created_at 이 cutoff 보다 이른 알림을 최대 limit 건 지우고 지운 건수를 돌려준다. 한 번에 오래 잠그지 않게 나눠 지운다. */
	int deleteCreatedBefore(@Param("cutoff") LocalDateTime cutoff, @Param("limit") int limit);

	/** 내가 받은 팀 초대(TEAM_INVITED 알림). 남의 것·다른 종류·없는 것은 빈 값. */
	Optional<TeamInvitation> findTeamInvitation(@Param("userId") long userId, @Param("id") long id);

	int deleteTeamInvitation(@Param("userId") long userId, @Param("id") long id);
}
