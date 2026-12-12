package com.ssafy.jobslab.global.client.work24;

import java.time.LocalDate;

/** 고용24 채용정보 목록 1건. externalId 는 wantedAuthNo, expiresAt 이 null 이면 "채용시까지" 같은 상시 공고다. */
public record Work24Posting(String externalId, String title, String company, String region, String career,
		LocalDate publishedAt, LocalDate expiresAt, String url) {
}
