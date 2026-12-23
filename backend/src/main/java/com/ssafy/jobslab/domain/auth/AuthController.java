package com.ssafy.jobslab.domain.auth;

import java.net.URI;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import com.ssafy.jobslab.domain.auth.email.MailRequestLimiter;
import com.ssafy.jobslab.global.error.ApiException;


@RestController
public class AuthController {
	private final AccountService accounts;
	private final SessionLogin sessionLogin;
	private final MailRequestLimiter limiter;

	public AuthController(AccountService accounts, SessionLogin sessionLogin, MailRequestLimiter limiter) {
		this.accounts = accounts;
		this.sessionLogin = sessionLogin;
		this.limiter = limiter;
	}

	// 로그인은 가입 규칙(PasswordRule)을 쓰지 않는다. 규칙 전에 가입한 회원(21자 이상 등)도 로그인할 수 있어야 한다.
	// 아이디 칸은 이메일 주소까지 받는다(users.login_id VARCHAR(100)).
	public record Credentials(@NotBlank @Size(max = EmailRule.MAX) String loginId,
			@NotBlank @Size(max = 72) String password) { }
	/** loginId 는 가입할 이메일 주소다. 인증 번호로 확인한 주소만 받는다(POST /api/auth/email/verify). */
	public record Registration(@NotBlank @Size(max = 200) String loginId,
			@NotBlank
			@Size(min = PasswordRule.MIN, max = PasswordRule.MAX, message = PasswordRule.MESSAGE)
			@Pattern(regexp = PasswordRule.PATTERN, message = PasswordRule.MESSAGE) String password,
			@NotBlank @Size(max = 50) String nickname,
			Boolean agreeTerms, Boolean agreePrivacy) { }
	public record UserResponse(long id, String loginId, String nickname, String role) implements java.io.Serializable, java.security.Principal {
		@Override
		@com.fasterxml.jackson.annotation.JsonIgnore
		public String getName() { return loginId; }
	}
	/** 로그인·세션 확인 응답. UserResponse 에 "온보딩을 봤는지"를 더한 것(계정에 저장, users.onboarding_seen_at). */
	public record MeResponse(long id, String loginId, String nickname, String role, boolean onboardingSeen) { }

	@PostMapping("/api/users")
	public ResponseEntity<UserResponse> register(@Valid @RequestBody Registration input, HttpServletRequest request) {
		UserResponse user = accounts.register(input, request.getSession(false));
		return ResponseEntity.created(URI.create("/api/users/" + user.id())).body(user);
	}

	@PostMapping("/api/auth/login")
	public MeResponse login(@Valid @RequestBody Credentials input, HttpServletRequest request, HttpServletResponse response) {
		limiter.checkLogin(input.loginId(), request.getRemoteAddr());
		AccountMapper.Account account;
		try {
			account = accounts.authenticate(input);
		} catch (ApiException e) {
			limiter.recordLoginFailure(input.loginId(), request.getRemoteAddr());
			throw e;
		}
		UserResponse user = account.user();
		sessionLogin.establish(user, account.passwordVersion(), request, response);
		return accounts.withOnboarding(user);
	}

	public record NicknameRequest(@NotBlank @Size(max = 50) String nickname) { }
	public record NicknameAvailability(boolean available) { }

	/** 가입 화면에서 닉네임 칸을 벗어날 때 확인한다. 최종 확인은 가입 요청이 다시 한다. 접속 주소 제한(429)을 건다. */
	@PostMapping("/api/auth/nickname/check")
	public NicknameAvailability checkNickname(@Valid @RequestBody NicknameRequest input, HttpServletRequest request) {
		limiter.acquireClient(MailRequestLimiter.Purpose.NICKNAME, "nickname", request.getRemoteAddr());
		return new NicknameAvailability(accounts.nicknameAvailable(input.nickname(), 0));
	}

	@GetMapping("/api/auth/me")
	public MeResponse me(Authentication authentication) {
		// 비회원은 오류가 아니라 "로그인 안 함"이므로 200 + 빈 본문을 준다(콘솔 401 오류 방지, 회의 D-20)
		if (authentication == null || !(authentication.getPrincipal() instanceof UserResponse user)) {
			return null;
		}
		return accounts.withOnboarding(user);
	}
}
