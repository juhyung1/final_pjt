package com.ssafy.jobslab.domain.auth;

import java.net.URI;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.web.bind.annotation.*;


@RestController
public class AuthController {
	private final AccountService accounts;
	private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

	public AuthController(AccountService accounts) {
		this.accounts = accounts;
	}

	// 로그인은 가입 규칙(PasswordRule)을 쓰지 않는다. 규칙 전에 가입한 회원(21자 이상 등)도 로그인할 수 있어야 한다.
	public record Credentials(@NotBlank @Size(max = 50) String loginId,
			@NotBlank @Size(max = 72) String password) { }
	public record Registration(@NotBlank @Size(max = 50) String loginId,
			@NotBlank
			@Size(min = PasswordRule.MIN, max = PasswordRule.MAX, message = PasswordRule.MESSAGE)
			@Pattern(regexp = PasswordRule.PATTERN, message = PasswordRule.MESSAGE) String password,
			@NotBlank @Size(max = 50) String name,
			@NotBlank @Size(max = 50) String nickname,
			Boolean agreeTerms, Boolean agreePrivacy) { }
	public record UserResponse(long id, String loginId, String nickname, String role) implements java.io.Serializable, java.security.Principal {
		@Override
		@com.fasterxml.jackson.annotation.JsonIgnore
		public String getName() { return loginId; }
	}
	/** 로그인·세션 확인 응답. UserResponse 에 "온보딩을 봤는지"를 더한 것(계정에 저장, users.onboarding_seen_at). */
	public record MeResponse(long id, String loginId, String nickname, String role, boolean onboardingSeen) { }
	public record Availability(boolean available) { }

	@GetMapping("/api/users/check-login-id")
	public Availability checkLoginId(@RequestParam String value) {
		return new Availability(accounts.available(value));
	}

	@PostMapping("/api/users")
	public ResponseEntity<UserResponse> register(@Valid @RequestBody Registration input) {
		UserResponse user = accounts.register(input);
		return ResponseEntity.created(URI.create("/api/users/" + user.id())).body(user);
	}

	@PostMapping("/api/auth/login")
	public MeResponse login(@Valid @RequestBody Credentials input, HttpServletRequest request, HttpServletResponse response) {
		UserResponse user = accounts.authenticate(input);
		Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(user, null,
				List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
		new ChangeSessionIdAuthenticationStrategy().onAuthentication(authentication, request, response);
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		SecurityContextHolder.setContext(context);
		contexts.saveContext(context, request, response);
		CookieCsrfTokenRepository.withHttpOnlyFalse().saveToken(null, request, response);
		return accounts.withOnboarding(user);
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
