package com.ssafy.jobslab.domain.notification;

/**
 * 알림 문장을 한곳에 모았다 (WD-01). 문장은 알림을 만들 때 notification.message 에 저장한다.
 * 닉네임은 넣지 않는다. 행위자는 actor_id 로 나중에 조인해서 보여 주고, 탈퇴한 사람은 "탈퇴한 사용자"로 보인다.
 * 팀 알림(피드백·채택·합류)만 어느 경험·팀인지 이름을 넣는다. 이름은 따옴표로 감싸 조사가 받침에 따라 바뀌지 않게 한다.
 */
public final class NotificationMessages {

	private NotificationMessages() {
	}

	public static String of(NotificationType type) {
		return switch (type) {
			case TEAM_FEEDBACK -> "내 경험에 새 피드백이 도착했어요.";
			case FEEDBACK_ADOPTED -> "내 피드백이 채택됐어요.";
			case TEAM_JOINED -> "새 팀원이 팀에 합류했어요.";
			case TEAM_INVITED -> "팀 초대를 받았어요.";
			case POST_COMMENT -> "내 글에 새 댓글이 달렸어요.";
			case COMMENT_REPLIED -> "내 댓글에 새 답글이 달렸어요.";
			case FOLLOWED -> "새 팔로워가 생겼어요.";
			case AI_JOB_SUCCEEDED -> "AI 작업이 완료됐어요.";
			case AI_JOB_FAILED -> "AI 작업이 실패했어요. 다시 시도해 주세요.";
			case DEADLINE_D1 -> "내일 마감인 일정이 있어요.";
			case MENTOR_ASSIGNED -> "멘토로 지정되었어요.";
			case MENTOR_REVOKED -> "멘토 역할이 해제되었어요.";
			case MENTOR_APPLICATION_REJECTED -> "멘토 신청이 반려되었어요.";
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

	/** 멘토 신청 반려 알림. 운영자가 사유를 적었으면 뒤에 붙인다(사유는 200자 이하라 알림 문장 한도 안에 든다). */
	public static String mentorApplicationRejected(String reason) {
		String base = of(NotificationType.MENTOR_APPLICATION_REJECTED);
		return reason == null || reason.isBlank() ? base : base + " 사유: " + reason.trim();
	}

	/** 경험 이름 앞부분만 문장에 넣는다(20자 넘으면 말줄임). */
	private static final int NAME_MAX = 20;

	/** 새 피드백 알림. 경험 이름이 없으면 기본 문장이다. */
	public static String teamFeedback(String experienceTitle) {
		String name = shorten(experienceTitle);
		return name == null ? of(NotificationType.TEAM_FEEDBACK) : "내 경험 '" + name + "'에 새 피드백이 도착했어요.";
	}

	/** 피드백 채택 알림(피드백 작성자가 받는다). 경험 이름이 없으면 기본 문장이다. */
	public static String feedbackAdopted(String experienceTitle) {
		String name = shorten(experienceTitle);
		return name == null ? of(NotificationType.FEEDBACK_ADOPTED) : "'" + name + "'에 남긴 내 피드백이 채택됐어요.";
	}

	/** 새 팀원 합류 알림. 팀 이름이 없으면 기본 문장이다. */
	public static String teamJoined(String teamName) {
		String name = shorten(teamName);
		return name == null ? of(NotificationType.TEAM_JOINED) : "새 팀원이 '" + name + "' 팀에 합류했어요.";
	}

	/** 팀 초대 알림. 팀 이름이 없으면 기본 문장이다. */
	public static String teamInvited(String teamName) {
		String name = shorten(teamName);
		return name == null ? of(NotificationType.TEAM_INVITED) : "'" + name + "' 팀에 초대받았어요.";
	}

	/** 줄바꿈·연속 공백을 한 칸으로 줄이고 20자까지만 남긴다. 비었으면 null. */
	static String shorten(String text) {
		if (text == null) {
			return null;
		}
		String t = text.strip().replaceAll("\\s+", " ");
		if (t.isEmpty()) {
			return null;
		}
		if (t.codePointCount(0, t.length()) <= NAME_MAX) {
			return t;
		}
		return t.substring(0, t.offsetByCodePoints(0, NAME_MAX)) + "…";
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
			case "COVER_REWRITE" -> "자소서 다시 쓰기";
			case "POSTING_HELPER" -> "공고 도우미";
			case "JOB_COMPARE" -> "직무 비교";
			default -> null;
		};
	}
}
