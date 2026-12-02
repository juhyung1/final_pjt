package com.ssafy.jobslab.domain.ai.service;

import java.util.Map;

/** 모델 응답 검사 결과. body 는 저장할 결과 JSON 의 Map, error 는 실패 이유 코드. 둘 중 하나만 있다. */
public record ValidationResult(Map<String, Object> body, String error) {

	static ValidationResult fail(String error) {
		return new ValidationResult(null, error);
	}

	public boolean ok() {
		return body != null;
	}
}
