package com.ssafy.jobslab.global.error;

import java.util.List;

import org.springframework.http.HttpStatus;

/**
 * 서비스에서 정해진 상태 코드와 오류 코드로 응답할 때 던진다.
 * {@link GlobalExceptionHandler}가 {@link ErrorResponse} 형식으로 바꾼다.
 */
public class ApiException extends RuntimeException {

	private final HttpStatus status;
	private final String code;
	private final List<ErrorResponse.FieldError> fieldErrors;

	public ApiException(HttpStatus status, String code, String message) {
		this(status, code, message, List.of());
	}

	/** 칸별 오류(field·reason)를 함께 내려 화면이 칸 옆에 문구를 띄울 수 있게 한다. */
	public ApiException(HttpStatus status, String code, String message, List<ErrorResponse.FieldError> fieldErrors) {
		super(message);
		this.status = status;
		this.code = code;
		this.fieldErrors = List.copyOf(fieldErrors);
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

	public List<ErrorResponse.FieldError> getFieldErrors() {
		return fieldErrors;
	}

}
