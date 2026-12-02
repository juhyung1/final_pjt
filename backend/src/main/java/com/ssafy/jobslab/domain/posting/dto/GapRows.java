package com.ssafy.jobslab.domain.posting.dto;

/** 공백 분석 매퍼 조회 결과. record 생성자에 칸 순서대로 들어가므로 XML 의 SELECT 칸 순서와 맞춘다. */
public final class GapRows {

	private GapRows() {
	}

	/** 공고 1건이 요구하는 역량 1개. 기술(skill)로 적힌 요구는 그 기술의 역량으로 바꿔 둔다. */
	public record RequirementRow(long postingId, long competencyId, String competencyName, String requirementType) {
	}

	/** 내 경험 1건에 붙은 역량 태그 1개. */
	public record EvidenceRow(long competencyId, long experienceId) {
	}

}
