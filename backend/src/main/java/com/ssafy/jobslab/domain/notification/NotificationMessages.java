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

	/**
	 * AI 작업 알림 문장. 어떤 기능의 결과인지 알 수 있게 기능 이름을 넣는다.
	 * 알 수 없는 기능(EXTRACT 등)이나 null 이면 기능 이름 없는 기본 문장({@link #of})을 쓴다.
	 * 조사가 받침에 따라 바뀌지 않도록 "○○ 결과가", "○○ 작업이" 꼴로 쓴다.
	 */
	public static String ofAiJob(NotificationType type, String feature) {
		String name = aiFeatureName(feature);
		if (name == null) {
			return of(type);
		}
		return switch (type) {
			case AI_JOB_SUCCEEDED -> name + " 결과가 준비됐어요.";
			case AI_JOB_FAILED -> name + " 작업이 실패했어요. 다시 시도해 주세요.";
			default -> of(type);
		};
	}

	private static String aiFeatureName(String feature) {
		if (feature == null) {
			return null;
		}
		return switch (feature) {
			case "ASSISTANT" -> "AI 도우미 답변";
			case "BRIEFING" -> "직무 분석 브리핑";
			case "EXPERIMENT" -> "실험 제안";
			case "RETRO" -> "회고 코칭";
			case "SKILL_TAG" -> "역량 추천";
			case "COVER_DRAFT" -> "자소서 초안";
			case "COVER_REVIEW" -> "자소서 첨삭";
			case "POSTING_HELPER" -> "공고 도우미";
			case "JOB_COMPARE" -> "직무 비교";
			default -> null;
		};
	}
}
