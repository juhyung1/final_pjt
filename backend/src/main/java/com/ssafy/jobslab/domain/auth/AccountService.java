package com.ssafy.jobslab.domain.auth;

import java.nio.charset.StandardCharsets;
import java.util.List;
import jakarta.servlet.http.HttpSession;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import com.ssafy.jobslab.domain.auth.email.SignupVerificationService;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse;

@Service
public class AccountService {
	private final AccountMapper accounts;
	private final PasswordEncoder encoder;
	private final SignupVerificationService verification;
	public AccountService(AccountMapper accounts, PasswordEncoder encoder, SignupVerificationService verification) {
		this.accounts = accounts;
		this.encoder = encoder;
		this.verification = verification;
	}

	/** 탈퇴한 회원의 표시 이름(WithdrawalService). 다른 회원이 쓰면 탈퇴한 사람처럼 보여서 막는다. */
	static final String WITHDRAWN_NICKNAME = "탈퇴한 사용자";

	/**
	 * 닉네임 중복 검사(12/21 QA). 탈퇴하지 않은 다른 회원과 같으면(앞뒤 공백·대소문자 무시) 409 NICKNAME_DUPLICATE.
	 * DB UNIQUE 는 걸지 않았다: 탈퇴한 회원은 모두 같은 닉네임이고, 운영 DB 에 이미 겹친 닉네임이 있을 수 있다.
	 * 그래서 거의 동시에 같은 닉네임으로 가입하면 둘 다 통과할 수 있다.
	 */
	public void checkNickname(String nickname, long excludeUserId) {
		if (!nicknameAvailable(nickname, excludeUserId)) {
			String message = "이미 사용 중인 닉네임이에요.";
			throw new ApiException(HttpStatus.CONFLICT, "NICKNAME_DUPLICATE", message,
					List.of(new ErrorResponse.FieldError("nickname", message)));
		}
	}

	/** checkNickname 과 같은 규칙으로 쓸 수 있는지만 답한다(가입 화면의 닉네임 확인). */
	public boolean nicknameAvailable(String nickname, long excludeUserId) {
		String value = nickname.trim();
		return !WITHDRAWN_NICKNAME.equals(value) && !accounts.nicknameTaken(value, excludeUserId);
	}

	/** 이메일 가입. 이 세션에서 인증 번호로 확인한 주소만 받는다(화면과 상관없이 서버가 본다). */
	public AuthController.UserResponse register(AuthController.Registration input, HttpSession session) {
		// 빠진 값(null)은 동의하지 않은 것으로 본다. boolean 으로 받으면 칸이 빠진 요청이 400 BAD_REQUEST(본문 해석 실패)가 돼 항목별 안내를 못 한다.
		requireAgreements(Boolean.TRUE.equals(input.agreeTerms()), Boolean.TRUE.equals(input.agreePrivacy()));
		String email = EmailRule.require(input.loginId(), "loginId");
		if (!verification.isVerified(email, session)) {
			String message = "이메일 인증을 먼저 해 주세요.";
			throw new ApiException(HttpStatus.BAD_REQUEST, "EMAIL_NOT_VERIFIED", message,
					List.of(new ErrorResponse.FieldError("loginId", message)));
		}
		// BCrypt 한도 안전장치. 가입 규칙(PasswordRule: 공백 뺀 ASCII 20자 이하)을 지키면 생기지 않는다.
		if (input.password().getBytes(StandardCharsets.UTF_8).length > 72)
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PASSWORD", "비밀번호는 UTF-8 기준 72바이트 이하여야 해요.");
		// 주소 중복을 먼저 알린다(같은 가입 요청을 다시 보낸 경우). 동시에 가입하면 아래 insert 의 UNIQUE 가 막는다.
		if (accounts.findByEmail(email) != null) throw emailTaken();
		checkNickname(input.nickname(), 0);
		try {
			accounts.insert(email, encoder.encode(input.password()), input.name(), input.nickname().trim());
		} catch (DuplicateKeyException e) {
			throw emailTaken();
		}
		verification.clear(session);
		return accounts.find(email).user();
	}

	private static ApiException emailTaken() {
		return new ApiException(HttpStatus.CONFLICT, "LOGIN_ID_DUPLICATE", "이미 가입된 이메일이에요.");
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

	/**
	 * 아이디(이메일 또는 이메일 가입 전에 만든 아이디)와 비밀번호를 확인한다. 적은 그대로 먼저 찾고,
	 * 없고 '@' 가 있으면 앞뒤 공백·대소문자를 무시해 다시 찾는다.
	 */
	AccountMapper.Account authenticate(AuthController.Credentials input) {
		var account = accounts.find(input.loginId());
		if (account == null && input.loginId().contains("@"))
			account = accounts.findByEmail(EmailRule.normalize(input.loginId()));
		// 구글로 가입한 회원은 비밀번호가 없다(빈 값). 비밀번호 로그인은 받지 않는다.
		if (account == null || !account.active() || account.passwordHash() == null || account.passwordHash().isEmpty()
				|| input.password().getBytes(StandardCharsets.UTF_8).length > 72
				|| !encoder.matches(input.password(), account.passwordHash()))
			throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "아이디 또는 비밀번호가 올바르지 않아요.");
		return account;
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
