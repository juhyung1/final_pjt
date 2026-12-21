package com.ssafy.jobslab.domain.notification;

/**
 * 알림 종류 (WD-01). DB 에는 CHECK 를 두지 않았으므로 이 enum 만 값 목록을 지킨다.
 * 서버 코드는 이 enum 으로만 notification.type 을 채운다.
 */
public enum NotificationType {
	TEAM_FEEDBACK,
	FEEDBACK_ADOPTED,
	TEAM_JOINED,
	POST_COMMENT,
	COMMENT_REPLIED,
	FOLLOWED,
	AI_JOB_SUCCEEDED,
	AI_JOB_FAILED,
	DEADLINE_D1,
	MENTOR_ASSIGNED
}
