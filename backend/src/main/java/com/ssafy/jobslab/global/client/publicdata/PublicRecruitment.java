package com.ssafy.jobslab.global.client.publicdata;

import java.time.LocalDate;

/** 공공기관 채용정보 한 건. 응답 필드 중 실시간 탭에 쓰는 것만 담는다. */
public record PublicRecruitment(
		long id,
		String title,
		String institution,
		String hireTypes,
		String recruitType,
		String regions,
		LocalDate startDate,
		LocalDate endDate,
		String sourceUrl) {
}
