package com.ssafy.jobslab.domain.notification;

/**
 * 알림 종류 (WD-01). DB 에는 CHECK 를 두지 않았으므로 이 enum 만 값 목록을 지킨다.
 * 서버 코드는 이 enum 으로만 notification.type 을 채운다.
 */
public enum NotificationType {
	TEAM_FEEDBACK,
	FEEDBACK_ADOPTED,
	TEAM_JOINED,
	/** 팀원이 나를 팀에 초대했다. 이 알림 한 건이 초대장이다: 수락·거절하면 지운다(TeamInvitationService). */
	TEAM_INVITED,
	POST_COMMENT,
	COMMENT_REPLIED,
	FOLLOWED,
	AI_JOB_SUCCEEDED,
	AI_JOB_FAILED,
	DEADLINE_D1,
	MENTOR_ASSIGNED,
	/** 운영자가 멘토 역할을 해제했다(MENTOR → USER). */
	MENTOR_REVOKED,
	/** 운영자가 멘토 신청을 반려했다. */
	MENTOR_APPLICATION_REJECTED
}
