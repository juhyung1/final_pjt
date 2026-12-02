package com.ssafy.jobslab.domain.auth;

import java.net.URI;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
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

import com.ssafy.jobslab.global.error.ApiException;

@RestController
public class AuthController {
	private final AccountService accounts;
	private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

	public AuthController(AccountService accounts) {
		this.accounts = accounts;
	}

	public record Credentials(@NotBlank @Size(max = 50) String loginId,
			@NotBlank @Size(max = 72) String password) { }
	public record Registration(@NotBlank @Size(max = 50) String loginId,
			@NotBlank @Size(min = 8, max = 72) String password,
			@NotBlank @Size(max = 50) String name,
			@NotBlank @Size(max = 50) String nickname) { }
	public record UserResponse(long id, String loginId, String nickname, String role) implements java.io.Serializable, java.security.Principal {
		@Override
		@com.fasterxml.jackson.annotation.JsonIgnore
		public String getName() { return loginId; }
	}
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
	public UserResponse login(@Valid @RequestBody Credentials input, HttpServletRequest request, HttpServletResponse response) {
		UserResponse user = accounts.authenticate(input);
		Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(user, null,
				List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
		new ChangeSessionIdAuthenticationStrategy().onAuthentication(authentication, request, response);
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		SecurityContextHolder.setContext(context);
		contexts.saveContext(context, request, response);
		CookieCsrfTokenRepository.withHttpOnlyFalse().saveToken(null, request, response);
		return user;
	}

	@GetMapping("/api/auth/me")
	public UserResponse me(Authentication authentication) {
		if (authentication == null || !(authentication.getPrincipal() instanceof UserResponse user)) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.");
		}
		return user;
	}
}
