package com.ssafy.jobslab.domain.job.dto;

import java.time.LocalDate;
import java.util.List;

/** 직무 기준선 대비 내 기록(S-18 4번). 회원 전용. */
public record BaselineResponse(Long jobRoleId, String baselineType, List<Item> items) {

	/** status: MY_RECORD(내 기록 있음) · UNCONFIRMED(미확인). */
	public record Item(Long id, String occupationName, String unitName, String elementName, String baselineType,
			String source, LocalDate baseDate, String status) {
	}

}
