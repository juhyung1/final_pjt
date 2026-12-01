package com.ssafy.jobslab.global.error;

import org.springframework.http.HttpStatus;

/**
 * 서비스에서 정해진 상태 코드와 오류 코드로 응답할 때 던진다.
 * {@link GlobalExceptionHandler}가 {@link ErrorResponse} 형식으로 바꾼다.
 */
public class ApiException extends RuntimeException {

	private final HttpStatus status;
	private final String code;

	public ApiException(HttpStatus status, String code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public static ApiException notFound(String code, String message) {
		return new ApiException(HttpStatus.NOT_FOUND, code, message);
	}

	public HttpStatus getStatus() {
		return status;
	}

	public String getCode() {
		return code;
	}

}
