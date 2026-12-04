package com.ssafy.jobslab.domain.share.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

/**
 * 멘토 공유 링크의 토큰 (JL15). 설계 2.6: SecureRandom 32바이트(256비트)를 URL-safe Base64(패딩 없음) 43자로 만든다.
 * 서버에는 SHA-256 16진수 64자만 저장하고 원문은 만들 때 응답에 한 번만 보인다. 입력이 이미 무작위 256비트라
 * 솔트나 느린 해시 없이 SHA-256 한 번이면 DB 가 새도 링크를 되살릴 수 없다.
 */
public final class ShareTokens {

	/** 토큰 원본 바이트 수. 128비트 이상 조건을 넘긴다. */
	public static final int RANDOM_BYTES = 32;
	/** 32바이트를 패딩 없이 Base64 로 쓴 글자 수. */
	public static final int TOKEN_LENGTH = 43;

	private static final Pattern FORMAT = Pattern.compile("[A-Za-z0-9_-]{" + TOKEN_LENGTH + "}");
	private static final SecureRandom RANDOM = new SecureRandom();

	private ShareTokens() {
	}

	public static String generate() {
		byte[] bytes = new byte[RANDOM_BYTES];
		RANDOM.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	/**
	 * 형식이 맞는지(43자 URL-safe). 틀린 값은 DB 를 보지 않고 404 로 끝내려고 서비스가 먼저 확인한다.
	 * matches() 는 전체 일치라 끝의 줄바꿈 같은 덤이 붙은 값도 걸러진다.
	 */
	public static boolean isWellFormed(String token) {
		return token != null && FORMAT.matcher(token).matches();
	}

	/** 저장·조회용 해시: 토큰의 SHA-256 소문자 16진수 64자. */
	public static String hash(String token) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 을 쓸 수 없어요.", e);
		}
	}

}
