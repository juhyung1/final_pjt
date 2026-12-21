package com.ssafy.jobslab.domain.auth;

import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse;

@Service
public class AccountService {
	private final AccountMapper accounts;
	private final PasswordEncoder encoder;
	public AccountService(AccountMapper accounts, PasswordEncoder encoder) {
		this.accounts = accounts;
		this.encoder = encoder;
	}

	public boolean available(String value) {
		if (value.isBlank() || value.length() > 50)
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_LOGIN_ID", "아이디를 확인해 주세요.");
		return accounts.find(value) == null;
	}

	/** 탈퇴한 회원의 표시 이름(WithdrawalService). 다른 회원이 쓰면 탈퇴한 사람처럼 보여서 막는다. */
	static final String WITHDRAWN_NICKNAME = "탈퇴한 사용자";

	/**
	 * 닉네임 중복 검사(12/21 QA). 탈퇴하지 않은 다른 회원과 같으면(앞뒤 공백·대소문자 무시) 409 NICKNAME_DUPLICATE.
	 * DB UNIQUE 는 걸지 않았다: 탈퇴한 회원은 모두 같은 닉네임이고, 운영 DB 에 이미 겹친 닉네임이 있을 수 있다.
	 * 그래서 거의 동시에 같은 닉네임으로 가입하면 둘 다 통과할 수 있다.
	 */
	public void checkNickname(String nickname, long excludeUserId) {
		String value = nickname.trim();
		if (WITHDRAWN_NICKNAME.equals(value) || accounts.nicknameTaken(value, excludeUserId)) {
			String message = "이미 사용 중인 닉네임이에요.";
			throw new ApiException(HttpStatus.CONFLICT, "NICKNAME_DUPLICATE", message,
					List.of(new ErrorResponse.FieldError("nickname", message)));
		}
	}

	public AuthController.UserResponse register(AuthController.Registration input) {
		// 빠진 값(null)은 동의하지 않은 것으로 본다. boolean 으로 받으면 칸이 빠진 요청이 400 BAD_REQUEST(본문 해석 실패)가 돼 항목별 안내를 못 한다.
		requireAgreements(Boolean.TRUE.equals(input.agreeTerms()), Boolean.TRUE.equals(input.agreePrivacy()));
		// BCrypt 한도 안전장치. 가입 규칙(PasswordRule: 공백 뺀 ASCII 20자 이하)을 지키면 생기지 않는다.
		if (input.password().getBytes(StandardCharsets.UTF_8).length > 72)
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "비밀번호는 UTF-8 기준 72바이트 이하여야 해요.");
		// 아이디 중복을 먼저 알린다(같은 가입 요청을 다시 보내면 아이디가 겹친 것이다). 동시에 가입하면 아래 insert 의 UNIQUE 가 막는다.
		if (accounts.find(input.loginId()) != null)
			throw new ApiException(HttpStatus.CONFLICT, "LOGIN_ID_DUPLICATE", "이미 사용 중인 아이디예요.");
		checkNickname(input.nickname(), 0);
		try {
			accounts.insert(input.loginId(), encoder.encode(input.password()), input.name(), input.nickname().trim());
		} catch (DuplicateKeyException e) {
			throw new ApiException(HttpStatus.CONFLICT, "LOGIN_ID_DUPLICATE", "이미 사용 중인 아이디예요.");
		}
		return accounts.find(input.loginId()).user();
	}

	/**
	 * 가입 필수 동의(이용약관·개인정보 수집·이용). 화면에서 체크해야 가입 버튼이 동작하지만 서버도 다시 본다.
	 * 빠진 항목마다 fieldErrors 를 붙여 400 TERMS_NOT_AGREED. 동의 시각은 insert 가 users.*_agreed_at 에 남긴다.
	 */
	public static void requireAgreements(boolean terms, boolean privacy) {
		if (terms && privacy) return;
		List<ErrorResponse.FieldError> errors = new java.util.ArrayList<>();
		if (!terms) errors.add(new ErrorResponse.FieldError("agreeTerms", "이용약관에 동의해 주세요."));
		if (!privacy) errors.add(new ErrorResponse.FieldError("agreePrivacy", "개인정보 수집·이용에 동의해 주세요."));
		throw new ApiException(HttpStatus.BAD_REQUEST, "TERMS_NOT_AGREED", "필수 약관에 동의해 주세요.", errors);
	}

	public AuthController.UserResponse authenticate(AuthController.Credentials input) {
		var account = accounts.find(input.loginId());
		// 구글로 가입한 회원은 비밀번호가 없다(빈 값). 비밀번호 로그인은 받지 않는다.
		if (account == null || !account.active() || account.passwordHash() == null || account.passwordHash().isEmpty()
				|| input.password().getBytes(StandardCharsets.UTF_8).length > 72
				|| !encoder.matches(input.password(), account.passwordHash()))
			throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "아이디 또는 비밀번호가 올바르지 않아요.");
		return account.user();
	}

	/** 세션 사용자에 "온보딩 봤는지"를 더한다. 세션에 든 사용자(UserResponse)는 로그인 때 굳어서, 값은 매번 DB 에서 읽는다. */
	public AuthController.MeResponse withOnboarding(AuthController.UserResponse user) {
		return new AuthController.MeResponse(user.id(), user.loginId(), user.nickname(), user.role(),
				accounts.onboardingSeen(user.id()));
	}

	public void markOnboardingSeen(long userId) {
		accounts.markOnboardingSeen(userId);
	}
}
