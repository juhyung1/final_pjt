package com.ssafy.jobslab.domain.auth;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse;

/**
 * 가입에 쓰는 이메일 주소 규칙. 주소는 users.login_id 에 그대로 들어가므로 앞뒤 공백을 지우고 소문자로 맞춘다.
 * 이메일 전에 만든 아이디(영문 아이디 등)에는 쓰지 않는다. 화면 규칙 frontend/src/features/account/accountRules.ts 와 같다.
 */
public final class EmailRule {
	public static final int MAX = 100;
	public static final String MESSAGE = "이메일 주소 형식으로 입력해 주세요.";
	private static final Pattern PATTERN = Pattern
			.compile("^[a-z0-9._%+'-]+@[a-z0-9-]+(\\.[a-z0-9-]+)*\\.[a-z]{2,}$");

	private EmailRule() { }

	public static String normalize(String raw) {
		return raw == null ? "" : raw.strip().toLowerCase(Locale.ROOT);
	}

	/** 정리한 주소를 돌려준다. 형식이 아니면 400 INVALID_EMAIL(field 칸 오류). */
	public static String require(String raw, String field) {
		String email = normalize(raw);
		if (email.length() > MAX || !PATTERN.matcher(email).matches())
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EMAIL", MESSAGE,
					List.of(new ErrorResponse.FieldError(field, MESSAGE)));
		return email;
	}
}
