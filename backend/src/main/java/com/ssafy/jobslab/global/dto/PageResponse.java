package com.ssafy.jobslab.global.dto;

import java.util.List;

/** 목록 응답 형식. API 명세 1.2절 `{content, page, size, totalElements}` 이다. */
public record PageResponse<T>(List<T> content, int page, int size, long totalElements) {

	/** 페이지를 나누지 않는 작은 목록(직무 4종, 역량 사전 등)을 한 페이지로 돌려준다. */
	public static <T> PageResponse<T> single(List<T> content) {
		return new PageResponse<>(content, 0, content.size(), content.size());
	}

}
