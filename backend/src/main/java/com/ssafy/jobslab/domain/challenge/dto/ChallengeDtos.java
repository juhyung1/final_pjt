package com.ssafy.jobslab.domain.challenge.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

/** F1312·F1313 챌린지. 매퍼 결과 record 는 SELECT 칸 순서와 맞춘다. */
public final class ChallengeDtos {

	private ChallengeDtos() {
	}

	// --- 응답 ---

	/**
	 * 목록 카드 (S-26·A-03). period: UPCOMING(시작 전)·ONGOING(진행 중)·ENDED(끝남).
	 * joined·achieved 는 로그인한 회원 기준이다.
	 */
	public record ChallengeSummary(long id, String title, long jobRoleId, String jobRoleName, String imageUrl,
			LocalDate startDate, LocalDate endDate, int targetCount, String period, boolean joined, int achieved) {
	}

	/** 상세 (S-27). participation 은 참여 중일 때만 있다. */
	public record ChallengeDetail(long id, String title, String description, long jobRoleId, String jobRoleName,
			String imageUrl, LocalDate startDate, LocalDate endDate, int targetCount, String period,
			Participation participation) {
	}

	public record Participation(LocalDateTime joinedAt, Progress progress, List<Certification> certifications) {
	}

	/** 달성도. rate 는 0~100 (목표를 넘겨도 100). */
	public record Progress(int achieved, int targetCount, int rate) {
	}

	/** 인증 한 건. label·activityDate 는 화면에 보일 활동 요약이다. */
	public record Certification(long id, String activityType, long activityId, String label, LocalDate activityDate,
			LocalDateTime createdAt) {
	}

	// --- 요청 ---

	public record CertificationRequest(@NotBlank String activityType, @NotNull Long activityId) {
	}

	/** AI 로 만들 이미지의 주제. 칸 검사는 등록과 같은 코드로 서비스에서 한다. */
	public record ImageDraftRequest(String title, String description, Long jobRoleId) {
	}

	// --- 매퍼 ---

	public record ChallengeRow(long id, String title, String description, long jobRoleId, String jobRoleName,
			String imagePath, LocalDate startDate, LocalDate endDate, int targetCount) {
	}

	/** 내 참여 (CANCELED 포함). achieved 는 지금도 남아 있는 활동의 인증 수다. */
	public record ParticipationRow(long id, long challengeId, String status, LocalDateTime joinedAt, int achieved) {
	}

	/** 체크아웃을 지우면 달성도에서 함께 빠질 유효 인증 수와 그 인증이 걸린 챌린지 수(중복 없음). QA D-30. */
	public record CheckinDeletionImpact(int certificationCount, int challengeCount) {
	}

	/** 인증할 활동. date 는 체크아웃 날짜 또는 회고 저장일(실험 완료일), status 는 실험 상태(체크아웃은 null). */
	public record ActivityRow(long id, String label, LocalDate date, String status) {
	}

	public static class ChallengeInsert {
		private Long id;
		private final long jobRoleId;
		private final String title;
		private final String description;
		private final String imagePath;
		private final LocalDate startDate;
		private final LocalDate endDate;
		private final int targetCount;
		private final long createdBy;

		public ChallengeInsert(long jobRoleId, String title, String description, String imagePath,
				LocalDate startDate, LocalDate endDate, int targetCount, long createdBy) {
			this.jobRoleId = jobRoleId;
			this.title = title;
			this.description = description;
			this.imagePath = imagePath;
			this.startDate = startDate;
			this.endDate = endDate;
			this.targetCount = targetCount;
			this.createdBy = createdBy;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getJobRoleId() {
			return jobRoleId;
		}

		public String getTitle() {
			return title;
		}

		public String getDescription() {
			return description;
		}

		public String getImagePath() {
			return imagePath;
		}

		public LocalDate getStartDate() {
			return startDate;
		}

		public LocalDate getEndDate() {
			return endDate;
		}

		public int getTargetCount() {
			return targetCount;
		}

		public long getCreatedBy() {
			return createdBy;
		}
	}

}
