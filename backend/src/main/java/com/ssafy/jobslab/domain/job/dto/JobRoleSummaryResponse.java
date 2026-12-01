package com.ssafy.jobslab.domain.job.dto;

import java.util.List;

/** 직무 목록 카드(S-17): 이름, 하는 일 요약, 핵심 역량 이름. */
public record JobRoleSummaryResponse(Long id, String name, String baselineType, String description,
		List<String> coreCompetencies) {
}
