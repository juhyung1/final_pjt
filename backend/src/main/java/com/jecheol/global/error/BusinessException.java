package com.jecheol.global.error;

/**
 * 업무 규칙 위반은 이 예외를 던진다. GlobalExceptionHandler가 공통 형식으로 바꾼다.
 * 예: throw new BusinessException(ErrorCode.NOT_FOUND);
 */
public class BusinessException extends RuntimeException {

    private final ErrorCode errorCode;

    public BusinessException(ErrorCode errorCode) {
        this(errorCode, null);
    }

    public BusinessException(ErrorCode errorCode, String message) {
        super(message != null ? message : errorCode.defaultMessage());
        this.errorCode = errorCode;
    }

    public ErrorCode errorCode() {
        return errorCode;
    }
}
