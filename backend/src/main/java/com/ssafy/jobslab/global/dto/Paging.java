package com.ssafy.jobslab.global.dto;

import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.global.error.ApiException;

/** 목록 API 의 쪽 번호 검사와 OFFSET 계산. 어긋나면 400 INVALID_PAGE. */
public final class Paging {

	public static final int MAX_SIZE = 50;

	private Paging() {
	}

	/** page·size 가 각각 맞아도 곱이 int 를 넘을 수 있어 long 으로 먼저 곱해 본다. */
	public static int offset(int page, int size) {
		if (page < 0 || size < 1 || size > MAX_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE",
					"page 는 0 이상, size 는 1~" + MAX_SIZE + " 사이로 주세요.");
		}
		return page * size;
	}

}
