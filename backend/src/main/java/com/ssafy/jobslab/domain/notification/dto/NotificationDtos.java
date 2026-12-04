package com.ssafy.jobslab.domain.notification.dto;

/**
 * 알림 DB 행 (WD-01). 응답 DTO 는 알림 조회 API 를 만드는 다음 PR 에서 추가한다.
 */
public final class NotificationDtos {

	private NotificationDtos() {
	}

	/** 채택된 피드백의 작성자와 그 피드백이 달린 경험. SELECT 칸 순서를 맞춰 생성자로 채운다. */
	public record FeedbackRef(long authorId, long experienceId) {
	}

	/** notification INSERT 값. INSERT 후 id 가 채워진다(useGeneratedKeys). */
	public static class NotificationInsert {
		private Long id;
		private final long userId;
		private final String type;
		private final String targetType;
		private final long targetId;
		private final Long actorId;
		private final String message;
		private final String dedupeKey;

		public NotificationInsert(long userId, String type, String targetType, long targetId, Long actorId, String message, String dedupeKey) {
			this.userId = userId;
			this.type = type;
			this.targetType = targetType;
			this.targetId = targetId;
			this.actorId = actorId;
			this.message = message;
			this.dedupeKey = dedupeKey;
		}

		public Long getId() { return id; }
		public void setId(Long id) { this.id = id; }
		public long getUserId() { return userId; }
		public String getType() { return type; }
		public String getTargetType() { return targetType; }
		public long getTargetId() { return targetId; }
		public Long getActorId() { return actorId; }
		public String getMessage() { return message; }
		public String getDedupeKey() { return dedupeKey; }
	}
}
