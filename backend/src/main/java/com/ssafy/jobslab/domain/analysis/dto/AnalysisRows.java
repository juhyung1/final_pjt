package com.ssafy.jobslab.domain.analysis.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** 매퍼 조회 결과. 결과는 record 생성자에 칸 순서대로 들어가므로 XML 의 SELECT 칸 순서와 맞춘다. */
public final class AnalysisRows {

	private AnalysisRows() {
	}

	public record JobRoleRow(long id, String name) {
	}

	public record RoleCompetencyRow(long jobRoleId, long competencyId) {
	}

	/** 기간 안 경험 1건의 역량 태그 1개. */
	public record ExperienceTagRow(long experienceId, int revision, long competencyId, int level) {
	}

	/** 직무를 고르고 다시 하고 싶은지(retry_intent)에 답한 체크아웃. */
	public record PreferenceCheckinRow(long id, long jobRoleId, int retryIntent, LocalDate doneDate) {
	}

	public record SnapshotRow(long id, LocalDate periodStart, LocalDate periodEnd, String exploreGoal,
			String formulaVersion, String dictionaryVersion, LocalDateTime createdAt, String status) {
	}

	public record ScoreRow(long snapshotId, long jobRoleId, String jobRoleName, BigDecimal experienceScore,
			BigDecimal preferenceScore, int evidenceCount, int preferenceDays, String quadrant, String holdReason) {
	}

	/** currentRevision 이 null 이면 원본이 지워졌다. */
	public record EvidenceStateRow(long snapshotId, String sourceType, long sourceId, int sourceRevision,
			Integer currentRevision) {
	}

	public record EvidenceExperienceRow(long experienceId, LocalDate doneDate, String task, long competencyId,
			String competencyName, int level) {
	}

	public record EvidenceCheckinRow(long checkinId, long experienceId, LocalDate doneDate, String task, String reason,
			Integer immersion, Integer retryIntent) {
	}

}
