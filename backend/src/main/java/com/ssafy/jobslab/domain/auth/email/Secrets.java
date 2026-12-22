package com.ssafy.jobslab.domain.auth.email;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;

/** 인증 번호·링크 토큰 만들기와 저장용 해시. */
final class Secrets {

	private static final SecureRandom RANDOM = new SecureRandom();

	private Secrets() { }

	/** 6자리 숫자(000000~999999). */
	static String code() {
		return String.format("%06d", RANDOM.nextInt(1_000_000));
	}

	/** 추측할 수 없는 32바이트 값(URL 에 그대로 쓸 수 있는 43글자). */
	static String token() {
		byte[] bytes = new byte[32];
		RANDOM.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	static String sha256(String value) {
		try {
			return HexFormat.of()
					.formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
