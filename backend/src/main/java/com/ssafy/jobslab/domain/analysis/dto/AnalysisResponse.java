package com.ssafy.jobslab.domain.analysis.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 분석 스냅샷 하나. status 는 조회할 때 근거 원본과 비교해 정한다 (CURRENT·STALE·INVALIDATED).
 * scores 는 직무별 결과이며, 직무끼리 점수를 비교하는 순위가 아니다 (통합명세서 17.1).
 */
public record AnalysisResponse(long id, String status, LocalDate periodStart, LocalDate periodEnd, String exploreGoal,
		String formulaVersion, String dictionaryVersion, LocalDateTime createdAt, List<ScoreResponse> scores) {

	/** 축이 근거 부족이면 null(화면은 "미확인"). 4분면은 두 축이 모두 있을 때만, 아니면 holdReason. */
	public record ScoreResponse(long jobRoleId, String jobRoleName, Double experienceScore, Double preferenceScore,
			int evidenceCount, int preferenceDays, String quadrant, String holdReason) {
	}

}
