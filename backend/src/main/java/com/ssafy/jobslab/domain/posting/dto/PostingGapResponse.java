package com.ssafy.jobslab.domain.posting.dto;

import java.util.List;

/**
 * 경험 공백 분석 (JL06, S-22).
 *
 * @param postingCount 기준 공고 수. 이 직무 공고 중 확정된 요구 역량이 1개 이상인 공고 (마감 공고 포함)
 * @param hasExperience 내 경험 기록이 1건이라도 있는지. 없으면 화면은 "아직 기록이 없어서 모두 공백이에요"를 보여 준다
 * @param gaps 내 기록에 근거가 없는 요구 역량. 요구 공고 수가 많은 순
 * @param evidenced 내 기록에 근거가 있는 요구 역량. 요구 공고 수가 많은 순
 */
public record PostingGapResponse(long jobRoleId, String jobRoleName, int postingCount, boolean hasExperience,
		List<CompetencyItem> gaps, List<CompetencyItem> evidenced) {

	/**
	 * @param postingCount 이 역량을 요구하는 공고 수
	 * @param requiredPostingCount 그중 필수(REQUIRED)로 요구하는 공고 수
	 * @param ratio 요구 공고 비율(%), 소수 첫째 자리
	 * @param experienceIds 이 역량 태그가 붙은 내 경험 id. 공백 역량이면 빈 목록
	 */
	public record CompetencyItem(long competencyId, String competencyName, int postingCount,
			int requiredPostingCount, double ratio, List<Long> experienceIds) {
	}

}
