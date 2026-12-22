package com.ssafy.jobslab.domain.analysis.dto;

import java.time.LocalDate;
import java.util.List;

/** 직무 하나의 점수 근거. items 가 비면 화면은 빈 상태를 보여 준다. */
public record EvidenceResponse(long analysisId, long jobRoleId, String jobRoleName, List<Item> items,
		List<String> nextQuestions) {

	/**
	 * sourceType EXPERIENCE: 경험 기록과 이 직무 핵심 역량 태그(level 1 도움 · 2 단독).
	 * sourceType CHECKIN: 이 직무를 고른 체크아웃. reason·immersion·retryIntent 가 채워진다.
	 */
	public record Item(String sourceType, long sourceId, long experienceId, LocalDate doneDate, String title,
			List<CompetencyLevel> competencies, String reason, Integer immersion, Integer retryIntent) {
	}

	public record CompetencyLevel(long competencyId, String name, int level) {
	}

}
