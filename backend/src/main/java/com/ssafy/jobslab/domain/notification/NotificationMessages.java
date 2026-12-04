package com.ssafy.jobslab.domain.notification;

/**
 * 알림 문장을 한곳에 모았다 (WD-01). 문장은 알림을 만들 때 notification.message 에 저장한다.
 * 닉네임은 넣지 않는다. 행위자는 actor_id 로 나중에 조인해서 보여 주고, 탈퇴한 사람은 "탈퇴한 사용자"로 보인다.
 */
public final class NotificationMessages {

	private NotificationMessages() {
	}

	public static String of(NotificationType type) {
		return switch (type) {
			case TEAM_FEEDBACK -> "내 경험에 새 피드백이 도착했어요.";
			case FEEDBACK_ADOPTED -> "내 피드백이 채택됐어요.";
			case TEAM_JOINED -> "새 팀원이 팀에 합류했어요.";
			case POST_COMMENT -> "내 글에 새 댓글이 달렸어요.";
			case FOLLOWED -> "새 팔로워가 생겼어요.";
			case AI_JOB_SUCCEEDED -> "AI 작업이 완료됐어요.";
			case AI_JOB_FAILED -> "AI 작업이 실패했어요. 다시 시도해 주세요.";
			case DEADLINE_D1 -> "내일 마감인 일정이 있어요.";
		};
	}
}
