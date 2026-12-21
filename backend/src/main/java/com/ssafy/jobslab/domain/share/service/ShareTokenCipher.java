package com.ssafy.jobslab.domain.share.service;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.Optional;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 공유 링크 토큰 원문을 암호화해 share_link.token_enc 에 두고, 주인이 언제든 복사할 수 있게 되돌리는 쪽 (WT-07).
 * <p>
 * AES-256-GCM: 토큰마다 무작위 12바이트 IV 를 새로 쓰고, 저장 값은 "v1:" + base64(IV | 암호문 | 태그 16바이트)다.
 * 추가 인증 데이터(AAD)로 그 행의 token_hash 를 묶어, 다른 행의 암호문을 옮겨 붙이거나 값을 고치면 복호화가 실패한다.
 * 조회는 계속 token_hash(SHA-256)로 하므로 공개 조회 규칙은 바뀌지 않는다.
 * <p>
 * 키는 app.share.token-key (환경 변수 SHARE_TOKEN_KEY, base64 로 쓴 32바이트). 비었거나 형식이 틀리면 꺼진 상태다:
 * 서버는 그대로 뜨고, 새 링크는 token_enc 가 NULL 이라(복사 불가) 예전처럼 동작한다. 키와 토큰은 로그에 남기지 않는다.
 */
@Component
public class ShareTokenCipher {

	private static final Logger log = LoggerFactory.getLogger(ShareTokenCipher.class);
	static final String VERSION = "v1:";
	private static final int KEY_BYTES = 32;
	private static final int IV_BYTES = 12;
	private static final int TAG_BITS = 128;
	private static final SecureRandom RANDOM = new SecureRandom();

	private final SecretKeySpec key;

	public ShareTokenCipher(@Value("${app.share.token-key:}") String base64Key) {
		this.key = parse(base64Key);
	}

	private static SecretKeySpec parse(String base64Key) {
		if (base64Key == null || base64Key.isBlank()) {
			return null;
		}
		try {
			byte[] bytes = Base64.getDecoder().decode(base64Key.trim());
			if (bytes.length != KEY_BYTES) {
				log.warn("SHARE_TOKEN_KEY 는 base64 로 쓴 32바이트여야 해서 링크 복사 기능을 끈다(서버는 계속 뜬다).");
				return null;
			}
			return new SecretKeySpec(bytes, "AES");
		} catch (IllegalArgumentException e) {
			log.warn("SHARE_TOKEN_KEY 가 base64 가 아니라서 링크 복사 기능을 끈다(서버는 계속 뜬다).");
			return null;
		}
	}

	public boolean isEnabled() {
		return key != null;
	}

	/** 암호화한 저장 값. 키가 없으면 null (token_enc 를 비워 둔다). */
	public String encrypt(String token, String tokenHash) {
		if (key == null) {
			return null;
		}
		try {
			byte[] iv = new byte[IV_BYTES];
			RANDOM.nextBytes(iv);
			Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
			cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
			cipher.updateAAD(tokenHash.getBytes(StandardCharsets.UTF_8));
			byte[] encrypted = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
			byte[] packed = new byte[IV_BYTES + encrypted.length];
			System.arraycopy(iv, 0, packed, 0, IV_BYTES);
			System.arraycopy(encrypted, 0, packed, IV_BYTES, encrypted.length);
			return VERSION + Base64.getEncoder().encodeToString(packed);
		} catch (GeneralSecurityException e) {
			// 원인 메시지에 값이 섞이지 않게 종류만 남긴다.
			throw new IllegalStateException("공유 토큰 암호화에 실패했어요: " + e.getClass().getSimpleName());
		}
	}

	/** 원문 토큰. 저장 값이 없거나, 키가 없거나, 버전·형식·태그가 맞지 않으면(고쳐졌거나 다른 키) 빈 값이다. */
	public Optional<String> decrypt(String stored, String tokenHash) {
		if (key == null || stored == null || !stored.startsWith(VERSION)) {
			return Optional.empty();
		}
		try {
			byte[] packed = Base64.getDecoder().decode(stored.substring(VERSION.length()));
			if (packed.length <= IV_BYTES) {
				return Optional.empty();
			}
			Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
			cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, Arrays.copyOfRange(packed, 0, IV_BYTES)));
			cipher.updateAAD(tokenHash.getBytes(StandardCharsets.UTF_8));
			String token = new String(cipher.doFinal(packed, IV_BYTES, packed.length - IV_BYTES), StandardCharsets.UTF_8);
			return ShareTokens.isWellFormed(token) && ShareTokens.hash(token).equals(tokenHash) ? Optional.of(token) : Optional.empty();
		} catch (GeneralSecurityException | IllegalArgumentException e) {
			return Optional.empty();
		}
	}

}
