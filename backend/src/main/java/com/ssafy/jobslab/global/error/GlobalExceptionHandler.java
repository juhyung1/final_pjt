package com.ssafy.jobslab.global.error;

import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

/**
 * 모든 오류를 {@link ErrorResponse} 형식으로 맞춘다.
 * Spring MVC 표준 예외(404, 405, 본문 파싱 실패 등)는 부모 클래스가 상태 코드를 정하고,
 * 본문만 이 형식으로 바꾼다.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

	@Override
	protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
			HttpHeaders headers, HttpStatusCode status, WebRequest request) {
		List<ErrorResponse.FieldError> fieldErrors = ex.getBindingResult().getFieldErrors().stream()
				.map(e -> new ErrorResponse.FieldError(e.getField(), e.getDefaultMessage()))
				.toList();
		ErrorResponse body = ErrorResponse.of("VALIDATION_FAILED", "입력값을 확인해 주세요.", fieldErrors);
		return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(body);
	}

	@Override
	protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
			HttpStatusCode statusCode, WebRequest request) {
		if (body instanceof ErrorResponse) {
			return super.handleExceptionInternal(ex, body, headers, statusCode, request);
		}
		HttpStatus status = HttpStatus.resolve(statusCode.value());
		String message = (status != null) ? status.getReasonPhrase() : "요청을 처리할 수 없어요.";
		ErrorResponse response = ErrorResponse.of(status != null ? status.name() : "ERROR", message);
		return super.handleExceptionInternal(ex, response, headers, statusCode, request);
	}

	/** 서비스가 정한 상태 코드·오류 코드 (예: 404 JOB_ROLE_NOT_FOUND). */
	@ExceptionHandler(ApiException.class)
	public ResponseEntity<ErrorResponse> handleApiException(ApiException ex) {
		return ResponseEntity.status(ex.getStatus())
				.body(ErrorResponse.of(ex.getCode(), ex.getMessage(), ex.getFieldErrors()));
	}

	/** 인증·인가 예외는 Security 필터 체인의 핸들러가 401·403으로 처리한다. */
	@ExceptionHandler({ AuthenticationException.class, AccessDeniedException.class })
	public void rethrowSecurityException(RuntimeException ex) {
		throw ex;
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<ErrorResponse> handleUnexpected(Exception ex) {
		ErrorResponse body = ErrorResponse.of("INTERNAL_ERROR", "서버에서 문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.");
		log.error("처리하지 못한 예외 requestId={}", body.requestId(), ex);
		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(body);
	}

}
