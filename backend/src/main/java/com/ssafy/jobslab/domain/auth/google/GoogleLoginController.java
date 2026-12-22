package com.ssafy.jobslab.domain.auth.google;

import java.net.URI;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.auth.AuthController;
import com.ssafy.jobslab.domain.auth.SessionLogin;
import com.ssafy.jobslab.global.error.ApiException;

import io.swagger.v3.oas.annotations.Operation;

/**
 * 구글 로그인(12/21). 브라우저가 직접 오가는 두 주소(start·callback)는 화면 이동(302)으로 답하고,
 * 가입 화면이 부르는 두 주소(pending·signup)는 JSON 으로 답한다. 네 주소 모두 비회원에게 열려 있다(SecurityConfig).
 * 결정 근거: docs/ares-0410/changes/2026-12-21-WT-07-구글-로그인.md
 */
@RestController
public class GoogleLoginController {

	public record PendingInfo(String email, String name) {
	}

	public record GoogleSignup(@NotBlank @Size(max = 50) String name, @NotBlank @Size(max = 50) String nickname,
			Boolean agreeTerms, Boolean agreePrivacy) {
	}

	public record SignupResult(AuthController.UserResponse user, String redirect) {
	}

	private final GoogleLoginService google;
	private final GoogleSignupService signups;
	private final SessionLogin sessionLogin;

	public GoogleLoginController(GoogleLoginService google, GoogleSignupService signups, SessionLogin sessionLogin) {
		this.google = google;
		this.signups = signups;
		this.sessionLogin = sessionLogin;
	}

	@Operation(summary = "구글 로그인 시작", description = "mode=login(기본)|reauth(탈퇴 전 재인증, 회원만). 구글 승인 화면으로 302. 키가 없으면 안내 경로로 302.")
	@GetMapping("/api/auth/google/start")
	public ResponseEntity<Void> start(@RequestParam(defaultValue = "login") String mode,
			@RequestParam(required = false) String redirect, Authentication auth, HttpServletRequest request) {
		GoogleLoginService.Mode m = "reauth".equals(mode) ? GoogleLoginService.Mode.REAUTH : GoogleLoginService.Mode.LOGIN;
		return redirect(google.start(request.getSession(true), m, userId(auth), redirect));
	}

	@Operation(summary = "구글 로그인 콜백", description = "구글이 돌아오는 주소. 로그인·가입 화면·재인증 결과 화면으로 302.")
	@GetMapping("/api/auth/google/callback")
	public ResponseEntity<Void> callback(@RequestParam(required = false) String code, @RequestParam(required = false) String state,
			@RequestParam(required = false) String error, Authentication auth, HttpServletRequest request,
			HttpServletResponse response) {
		GoogleLoginService.Outcome outcome = google.complete(request.getSession(false), userId(auth), code, state, error);
		if (outcome.login() != null) {
			sessionLogin.establish(outcome.login(), request, response);
		}
		return redirect(outcome.path());
	}

	@Operation(summary = "구글 가입 대기 정보", description = "처음 들어온 구글 계정의 이메일·이름(가입 화면 미리 채우기). 없거나 10분이 지났으면 404 NO_GOOGLE_SIGNUP.")
	@GetMapping("/api/auth/google/pending")
	public PendingInfo pending(HttpServletRequest request) {
		var p = google.pendingSignup(request.getSession(false)).orElseThrow(GoogleLoginController::noPending);
		return new PendingInfo(p.email(), p.name());
	}

	@Operation(summary = "구글 가입 완료", description = "이름·닉네임·필수 약관 동의. 가입 뒤 바로 로그인한다. 약관 400 TERMS_NOT_AGREED, 닉네임 409 NICKNAME_DUPLICATE.")
	@PostMapping("/api/auth/google/signup")
	public ResponseEntity<SignupResult> signup(@Valid @RequestBody GoogleSignup input, HttpServletRequest request,
			HttpServletResponse response) {
		var pending = google.pendingSignup(request.getSession(false)).orElseThrow(GoogleLoginController::noPending);
		AuthController.UserResponse user = signups.register(pending.sub(), pending.email(), input.name(), input.nickname(),
				input.agreeTerms(), input.agreePrivacy());
		google.clearPendingSignup(request.getSession(false));
		sessionLogin.establish(user, request, response);
		return ResponseEntity.created(URI.create("/api/users/" + user.id())).body(new SignupResult(user, pending.redirect()));
	}

	private static Long userId(Authentication auth) {
		return auth != null && auth.getPrincipal() instanceof AuthController.UserResponse user ? user.id() : null;
	}

	private static ResponseEntity<Void> redirect(String location) {
		return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(location)).cacheControl(CacheControl.noStore()).build();
	}

	private static ApiException noPending() {
		return ApiException.notFound("NO_GOOGLE_SIGNUP", "구글 가입 정보가 없거나 시간이 지났어요. 구글로 다시 시작해 주세요.");
	}
}
