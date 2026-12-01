package com.ssafy.jobslab.global.error;

import java.util.List;
import java.util.UUID;

/**
 * 오류 응답 본문. API 명세 1.3절의 형식이다.
 * fieldErrors는 입력 검증 오류가 아니면 빈 목록이다.
 */
public record ErrorResponse(String code, String message, List<FieldError> fieldErrors, String requestId) {

	public record FieldError(String field, String reason) {
	}

	public static ErrorResponse of(String code, String message) {
		return new ErrorResponse(code, message, List.of(), newRequestId());
	}

	public static ErrorResponse of(String code, String message, List<FieldError> fieldErrors) {
		return new ErrorResponse(code, message, fieldErrors, newRequestId());
	}

	private static String newRequestId() {
		return UUID.randomUUID().toString().substring(0, 8);
	}

}
