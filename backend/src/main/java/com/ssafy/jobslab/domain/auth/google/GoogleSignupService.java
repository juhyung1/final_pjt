package com.ssafy.jobslab.domain.auth.google;

import java.security.SecureRandom;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.AccountService;
import com.ssafy.jobslab.domain.auth.AuthController;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 구글로 처음 들어온 사람의 가입(DB 쓰기만, 트랜잭션). 구글 호출은 GoogleLoginService 가 먼저 끝낸다.
 * 로그인 ID 는 사람이 쓰지 않는 무작위 값이다("google_" + 16자). 구글 계정 번호를 넣지 않아 ID 로 계정이 드러나지 않고,
 * 탈퇴해도 login_id 가 남으므로(재가입 막기) 같은 구글 계정으로 다시 가입할 때 겹치지 않는다.
 */
@Service
public class GoogleSignupService {
	static final String LOGIN_ID_PREFIX = "google_";
	private static final char[] ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789".toCharArray();
	private static final int PROVIDER_LOGIN_MAX = 100; // oauth_account.provider_login

	private final GoogleAccountMapper mapper;
	private final AccountService accounts;
	private final SecureRandom random = new SecureRandom();

	public GoogleSignupService(GoogleAccountMapper mapper, AccountService accounts) {
		this.mapper = mapper;
		this.accounts = accounts;
	}

	/** 약관·닉네임은 비밀번호 가입과 같은 규칙. 같은 구글 계정이 동시에 가입하면 늦은 쪽은 409 GOOGLE_ALREADY_REGISTERED. */
	@Transactional
	public AuthController.UserResponse register(String sub, String email, String name, String nickname, Boolean agreeTerms,
			Boolean agreePrivacy) {
		AccountService.requireAgreements(Boolean.TRUE.equals(agreeTerms), Boolean.TRUE.equals(agreePrivacy));
		accounts.checkNickname(nickname, 0);
		if (mapper.findUserByGoogle(sub).isPresent()) {
			throw alreadyRegistered();
		}
		String loginId = LOGIN_ID_PREFIX + randomSuffix();
		mapper.insertUser(loginId, name.strip(), nickname.strip());
		long userId = mapper.findUserId(loginId);
		String login = email.length() > PROVIDER_LOGIN_MAX ? "" : email;
		try {
			mapper.insertLink(userId, sub, login);
		} catch (DuplicateKeyException e) {
			throw alreadyRegistered(); // 트랜잭션이 되돌려져 위에서 만든 회원 행도 남지 않는다
		}
		return mapper.findUser(userId);
	}

	private String randomSuffix() {
		char[] out = new char[16];
		for (int i = 0; i < out.length; i++) {
			out[i] = ALPHABET[random.nextInt(ALPHABET.length)];
		}
		return new String(out);
	}

	private static ApiException alreadyRegistered() {
		return new ApiException(HttpStatus.CONFLICT, "GOOGLE_ALREADY_REGISTERED", "이미 가입된 구글 계정이에요. 구글로 로그인해 주세요.");
	}
}
