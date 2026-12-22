package com.ssafy.jobslab.domain.auth.email;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.auth.PasswordRule;
import com.ssafy.jobslab.domain.notification.service.NotificationStream;

/**
 * 비회원이 쓰는 이메일 인증·비밀번호 찾기 요청. 접속 주소는 서버가 정한 {@code getRemoteAddr()} 만 쓴다:
 * 운영에서는 Caddy 가 X-Forwarded-For 를 새로 쓰고 Spring(SERVER_FORWARD_HEADERS_STRATEGY)이 그 값을 반영한다.
 * 토큰·번호는 주소(URL)가 아니라 본문으로만 받아 접속 기록에 남지 않는다.
 */
@RestController
@RequestMapping("/api/auth")
public class EmailAuthController {

	public record EmailRequest(@NotBlank @Size(max = 200) String email) { }
	public record CodeRequest(@NotBlank @Size(max = 200) String email, @NotBlank @Size(max = 20) String code) { }
	public record TokenRequest(@NotBlank @Size(max = 100) String token) { }
	public record ResetRequest(@NotBlank @Size(max = 100) String token,
			@NotBlank @Size(min = PasswordRule.MIN, max = PasswordRule.MAX, message = PasswordRule.MESSAGE)
			@Pattern(regexp = PasswordRule.PATTERN, message = PasswordRule.MESSAGE) String password) { }
	public record Sent(int cooldownSeconds) { }

	private final SignupVerificationService verification;
	private final PasswordService passwords;
	private final NotificationStream notificationStream;

	public EmailAuthController(SignupVerificationService verification, PasswordService passwords,
			NotificationStream notificationStream) {
		this.verification = verification;
		this.passwords = passwords;
		this.notificationStream = notificationStream;
	}

	@PostMapping("/email/code")
	public Sent sendCode(@Valid @RequestBody EmailRequest input, HttpServletRequest request) {
		verification.sendCode(input.email(), request.getRemoteAddr());
		return new Sent(MailRequestLimiter.COOLDOWN_SECONDS);
	}

	@PostMapping("/email/verify")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void verifyCode(@Valid @RequestBody CodeRequest input, HttpServletRequest request) {
		verification.verify(input.email(), input.code(), request.getSession(true));
	}

	@PostMapping("/password/forgot")
	public Sent forgot(@Valid @RequestBody EmailRequest input, HttpServletRequest request) {
		passwords.forgot(input.email(), request.getRemoteAddr());
		return new Sent(MailRequestLimiter.COOLDOWN_SECONDS);
	}

	@PostMapping("/password/reset/check")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void check(@Valid @RequestBody TokenRequest input) {
		passwords.check(input.token());
	}

	@PostMapping("/password/reset")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void reset(@Valid @RequestBody ResetRequest input) {
		long userId = passwords.reset(input.token(), input.password());
		// 커밋한 뒤에 실시간 알림 연결을 끊는다. 다시 붙을 때 예전 세션은 거절된다.
		notificationStream.disconnect(userId);
	}
}
