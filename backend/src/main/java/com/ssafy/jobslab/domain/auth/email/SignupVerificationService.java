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
	private final MailRequestLimiter limiter;
	private final AccountMailer mailer;
	private final PasswordEncoder encoder;
	private final SiteLinks links;

	public SignupVerificationService(EmailAuthMapper mapper, MailRequestLimiter limiter, AccountMailer mailer,
			PasswordEncoder encoder, SiteLinks links) {
		this.mapper = mapper;
		this.limiter = limiter;
		this.mailer = mailer;
		this.encoder = encoder;
		this.links = links;
	}

	/**
	 * 인증 번호를 보낸다. 이미 계정이 있는 주소에는 번호 대신 "이미 가입돼 있어요" 안내를 보낸다.
	 * 저장하는 일과 응답은 두 경우가 같아서 이 요청으로는 가입 여부를 알 수 없다.
	 */
	public void sendCode(String rawEmail, String clientAddress) {
		if (!mailer.isReady())
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_NOT_CONFIGURED",
					"이메일 인증은 아직 준비 중이에요. Google 계정으로 가입해 주세요.");
		String email = EmailRule.require(rawEmail, "email");
		limiter.acquire(MailRequestLimiter.Purpose.SIGNUP, email, clientAddress);
		EmailAuthMapper.Owner owner = mapper.findByEmail(email);
		String code = Secrets.code();
		String emailHash = Secrets.sha256(email);
		LocalDateTime now = LocalDateTime.now();
		mapper.deleteCode(emailHash);
		// 이미 계정이 있으면 아무도 모르는 값을 저장한다. 번호를 맞혀 보는 응답도 새 주소와 같아진다.
		mapper.insertCode(emailHash, encoder.encode(owner == null ? code : Secrets.token()),
				now.plusMinutes(CODE_MINUTES), now);
		try {
			if (owner == null) mailer.send(email, "[FitRoute] 이메일 인증 번호", codeText(code));
			else mailer.send(email, "[FitRoute] 이미 가입된 이메일이에요", registeredText(owner));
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
		return "FitRoute 이메일 인증 번호예요.\n\n인증 번호: " + code + "\n\n" + CODE_MINUTES
				+ "분 안에 가입 화면에 입력해 주세요.\n직접 요청하지 않았다면 이 메일은 지워 주세요.";
	}

	private String registeredText(EmailAuthMapper.Owner owner) {
		String text = owner.active()
				? "이 이메일은 이미 FitRoute 계정에 쓰이고 있어 새로 가입할 수 없어요.\n로그인하거나, 비밀번호를 잊었다면 로그인 화면의 '비밀번호 찾기'를 이용해 주세요."
				: "이 이메일은 탈퇴한 FitRoute 계정에 쓰인 주소라 다시 가입할 수 없어요.";
		if (owner.active() && links.isConfigured()) text += "\n\n로그인: " + links.login();
		return text + "\n\n직접 요청하지 않았다면 이 메일은 지워 주세요.";
	}

	private static ApiException codeError(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message,
				List.of(new ErrorResponse.FieldError("code", message)));
	}

	private record Verified(String email, long expiresAt) implements Serializable {
	}
}
