package com.ssafy.jobslab.domain.posting.dto;

import jakarta.validation.constraints.NotBlank;

/** JL05 요구 역량 검수 (A-02). 매퍼 결과 record 는 SELECT 칸 순서와 맞춘다. */
public final class RequirementReviewDtos {

	private RequirementReviewDtos() {
	}

	/** 검수 카드 한 장. competencyId 는 기술이 있으면 그 기술의 역량이다. */
	public record ReviewItem(long id, long postingId, String postingTitle, String company, long jobRoleId,
			String jobRoleName, Long competencyId, String competencyName, Long skillId, String skillName,
			String requirementType, String quote, Integer quoteStart, Integer quoteEnd, String extractedBy,
			String reviewStatus) {
	}

	/** 저장된 값 그대로 (기술이 있으면 competencyId 는 보통 null). */
	public record StoredRow(long id, Long competencyId, Long skillId, String requirementType) {
	}

	/** reviewStatus: APPROVED·EDITED·EXCLUDED. 나머지는 바꿀 때만 보낸다. */
	public record ReviewRequest(@NotBlank String reviewStatus, Long competencyId, Long skillId,
			String requirementType) {
	}

}
