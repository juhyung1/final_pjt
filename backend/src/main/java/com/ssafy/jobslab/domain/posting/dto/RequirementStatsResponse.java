package com.ssafy.jobslab.domain.posting.dto;

import java.util.List;

/**
 * 직무별 요구 역량 집계 (S-17 직무 비교, S-18 직무 상세). 공개 정보만 센다.
 *
 * @param postingCount 기준 공고 수. 이 직무 공고 중 확정된 요구 역량이 1개 이상인 공고 (마감 공고 포함)
 * @param items 요구 공고 수가 많은 순
 */
public record RequirementStatsResponse(long jobRoleId, String jobRoleName, int postingCount, List<Item> items) {

	/** @param ratio 이 역량을 요구하는 공고 비율(%), 소수 첫째 자리 */
	public record Item(long competencyId, String competencyName, int postingCount, double ratio) {
	}

}
