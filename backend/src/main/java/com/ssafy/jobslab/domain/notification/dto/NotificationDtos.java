package com.ssafy.jobslab.domain.notification.dto;

import java.time.LocalDateTime;

/**
 * 알림 DB 행과 조회 API 응답 모양 (WD-01).
 */
public final class NotificationDtos {

	private NotificationDtos() {
	}

	/** 채택된 피드백의 작성자와 그 피드백이 달린 경험. SELECT 칸 순서를 맞춰 생성자로 채운다. */
	public record FeedbackRef(long authorId, long experienceId) {
	}

	/** AI 작업의 주인과 기능(BRIEFING 등). 알림 받는 사람과 문장에 쓴다. SELECT 칸 순서를 맞춰 생성자로 채운다. */
	public record AiJobRef(long ownerId, String feature) {
	}

	/**
	 * 알림 한 건의 응답 모양(API 명세 2.15 NotificationItem). 목록·읽음·SSE notification 이벤트가 같은 모양을 쓴다.
	 * SELECT 칸 순서를 맞춰 생성자로 채운다. actorNickname 은 users 와 조인한 지금 닉네임이고,
	 * 탈퇴한 회원이면 "탈퇴한 사용자", actorId 가 null 이면 null 이다.
	 * 끝의 여섯 칸은 targetType 이 AI_JOB 일 때만 채운다(ai_job 을 target_id 로 조인). 어느 AI 기능인지(aiFeature)와
	 * 화면 이동에 쓸 id 들이고, 그 작업에 없는 id 와 다른 알림 종류는 모두 null 이다.
	 */
	public record NotificationItem(long id, String type, String targetType, long targetId, Long actorId, String actorNickname,
			String message, LocalDateTime readAt, LocalDateTime createdAt, String aiFeature, Long snapshotId, Long jobRoleId,
			Long postingId, Long experienceId, Long experimentId) {
	}

	/** 마감 D-1 알림 대상 일정 한 건. postingId 는 일정에 연결된 공고이고 연결이 없으면 null 이다. */
	public record DeadlineSchedule(long scheduleId, long userId, Long postingId) {
	}

	/** GET /api/notifications/unread-count 응답, SSE unread-count 이벤트 data. */
	public record UnreadCount(int count) {
	}

	/** PATCH /api/notifications/read-all 응답. 이번에 읽음 처리한 건수. */
	public record ReadAllResult(int updatedCount) {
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
