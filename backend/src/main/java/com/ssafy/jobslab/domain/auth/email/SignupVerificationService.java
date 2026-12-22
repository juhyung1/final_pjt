package com.ssafy.jobslab.domain.auth.email;

import java.io.Serializable;
import java.time.LocalDateTime;
import java.util.List;

import jakarta.servlet.http.HttpSession;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.domain.auth.EmailRule;
import com.ssafy.jobslab.domain.auth.google.GoogleAccountMapper;
import com.ssafy.jobslab.global.client.mail.AccountMailer;
import com.ssafy.jobslab.global.client.mail.MailDeliveryException;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse;

/**
 * 가입 전 이메일 확인. 6자리 번호를 메일로 보내고(10분, 5번까지), 맞히면 그 주소를 세션에 적어
 * 30분 안의 가입(POST /api/users)만 받는다. DB 트랜잭션 없이 저장한 뒤 메일을 보낸다.
 */
@Service
public class SignupVerificationService {

	private static final Logger log = LoggerFactory.getLogger(SignupVerificationService.class);

	public static final int CODE_MINUTES = 10;
	public static final int MAX_ATTEMPTS = 5;
	static final int VERIFIED_MINUTES = 30;
	static final String SESSION_KEY = "signup.verifiedEmail";

	private final EmailAuthMapper mapper;
	private final GoogleAccountMapper googleAccounts;
	private final MailRequestLimiter limiter;
	private final AccountMailer mailer;
	private final PasswordEncoder encoder;

	public SignupVerificationService(EmailAuthMapper mapper, GoogleAccountMapper googleAccounts,
			MailRequestLimiter limiter, AccountMailer mailer, PasswordEncoder encoder) {
		this.mapper = mapper;
		this.googleAccounts = googleAccounts;
		this.limiter = limiter;
		this.mailer = mailer;
		this.encoder = encoder;
	}

	/**
	 * 인증 번호를 보낸다. 이미 쓰는 주소(탈퇴한 회원, 구글 가입 포함)면 번호를 저장하지도 메일을 보내지도 않고
	 * 409 LOGIN_ID_DUPLICATE 로 바로 알린다. 가입 여부를 알 수 있게 되는 대신 접속 주소 제한에 함께 센다.
	 */
	public void sendCode(String rawEmail, String clientAddress) {
		if (!mailer.isReady())
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_NOT_CONFIGURED",
					"이메일 인증은 아직 준비 중이에요. Google 계정으로 가입해 주세요.");
		String email = EmailRule.require(rawEmail, "email");
		if (mapper.findByEmail(email) != null || googleAccounts.countGoogleEmail(email) > 0) {
			limiter.acquireClient(MailRequestLimiter.Purpose.SIGNUP, email, clientAddress);
			throw emailUsed();
		}
		limiter.acquire(MailRequestLimiter.Purpose.SIGNUP, email, clientAddress);
		String code = Secrets.code();
		String emailHash = Secrets.sha256(email);
		LocalDateTime now = LocalDateTime.now();
		mapper.deleteCode(emailHash);
		mapper.insertCode(emailHash, encoder.encode(code), now.plusMinutes(CODE_MINUTES), now);
		try {
			mailer.send(email, "[Fitroute] 이메일 인증 번호", codeText(code));
		} catch (MailDeliveryException e) {
			mapper.deleteCode(emailHash);
			log.warn("인증 메일을 보내지 못했습니다: {}", e.getMessage());
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_SEND_FAILED",
					"메일을 보내지 못했어요. 1분 뒤에 다시 시도해 주세요.");
		}
	}

	/** 번호가 맞으면 세션에 확인한 주소를 적는다. */
	public void verify(String rawEmail, String code, HttpSession session) {
		String email = EmailRule.require(rawEmail, "email");
		LocalDateTime now = LocalDateTime.now();
		EmailAuthMapper.SignupCode saved = mapper.findCode(Secrets.sha256(email));
		if (saved == null) throw codeError("CODE_INVALID", "인증 번호를 다시 받아 주세요.");
		if (!saved.expiresAt().isAfter(now))
			throw codeError("CODE_EXPIRED", "인증 번호의 유효 시간이 지났어요. 다시 받아 주세요.");
		if (saved.attempts() >= MAX_ATTEMPTS || mapper.countAttempt(saved.id(), MAX_ATTEMPTS, now) != 1)
			throw codeError("CODE_ATTEMPTS_EXCEEDED", "여러 번 틀렸어요. 인증 번호를 다시 받아 주세요.");
		if (!encoder.matches(code.strip(), saved.codeHash()))
			throw codeError("CODE_MISMATCH", "인증 번호가 맞지 않아요.");
		if (mapper.consumeCode(saved.id()) != 1) throw codeError("CODE_INVALID", "인증 번호를 다시 받아 주세요.");
		markVerified(session, email);
	}

	static void markVerified(HttpSession session, String email) {
		session.setAttribute(SESSION_KEY, new Verified(email, System.currentTimeMillis() + VERIFIED_MINUTES * 60_000L));
	}

	/** 이 세션에서 그 주소를 확인했는지. email 은 정리한 주소. */
	public boolean isVerified(String email, HttpSession session) {
		return session != null && session.getAttribute(SESSION_KEY) instanceof Verified verified
				&& verified.email().equals(email) && verified.expiresAt() > System.currentTimeMillis();
	}

	/** 가입에 한 번 쓰면 지운다. */
	public void clear(HttpSession session) {
		session.removeAttribute(SESSION_KEY);
	}

	private String codeText(String code) {
		return "Fitroute 이메일 인증 번호예요.\n\n인증 번호: " + code + "\n\n" + CODE_MINUTES
				+ "분 안에 가입 화면에 입력해 주세요.\n직접 요청하지 않았다면 이 메일은 지워 주세요.";
	}

	private static ApiException emailUsed() {
		String message = "이미 사용된 이메일이에요";
		return new ApiException(HttpStatus.CONFLICT, "LOGIN_ID_DUPLICATE", message,
				List.of(new ErrorResponse.FieldError("email", message)));
	}

	private static ApiException codeError(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message,
				List.of(new ErrorResponse.FieldError("code", message)));
	}

	private record Verified(String email, long expiresAt) implements Serializable {
	}
}
