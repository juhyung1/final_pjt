package com.jecheol.global.error;

import java.util.List;

/** 모든 4xx·5xx 응답 본문. */
public record ErrorResponse(
        int status,
        String code,
        String message,
        List<FieldError> fieldErrors,
        String path
) {
    public record FieldError(String field, String reason) {
    }

    public static ErrorResponse of(ErrorCode code, String message, List<FieldError> fieldErrors, String path) {
        return new ErrorResponse(
                code.status().value(),
                code.name(),
                message != null ? message : code.defaultMessage(),
                fieldErrors != null ? fieldErrors : List.of(),
                path);
    }
}
