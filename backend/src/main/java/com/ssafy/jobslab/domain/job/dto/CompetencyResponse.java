package com.ssafy.jobslab.domain.job.dto;

/** 역량 사전 항목. 화면 표현(displayName)과 원천 NCS 능력단위를 함께 준다. */
public record CompetencyResponse(Long id, String displayName, String ncsCode, String ncsUnitName,
		String dictionaryVersion) {
}
