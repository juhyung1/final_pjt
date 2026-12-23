package com.ssafy.jobslab.domain.auth.email;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.EmailRule;
import com.ssafy.jobslab.global.client.mail.AccountMailer;
import com.ssafy.jobslab.global.client.mail.MailDeliveryException;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse;

/**
 * 비밀번호 찾기(메일의 한 번용 링크, 10분)와 마이페이지 비밀번호 변경.
 * 바꾸면 password_version 이 올라 다른 로그인 세션이 끊기고, 남은 링크는 모두 못 쓰게 된다.
 */
@Service
public class PasswordService {

	private static final Logger log = LoggerFactory.getLogger(PasswordService.class);

	public static final int LINK_MINUTES = 10;
	private static final String MISMATCH = "CURRENT_PASSWORD_MISMATCH";

	private final EmailAuthMapper mapper;
	private final MailRequestLimiter limiter;
	private final AccountMailer mailer;
	private final PasswordEncoder encoder;
	private final SiteLinks links;
	private final TaskExecutor executor;
	private final PasswordCheckLimiter checkLimiter;

	public PasswordService(EmailAuthMapper mapper, MailRequestLimiter limiter, AccountMailer mailer,
			PasswordEncoder encoder, SiteLinks links, @Qualifier("accountMailExecutor") TaskExecutor executor,
			PasswordCheckLimiter checkLimiter) {
		this.checkLimiter = checkLimiter;
		this.mapper = mapper;
		this.limiter = limiter;
		this.mailer = mailer;
		this.encoder = encoder;
		this.links = links;
		this.executor = executor;
	}

	/**
	 * 비밀번호 찾기. 가입 여부와 상관없이 같은 검사와 응답을 하고, 계정을 찾아 메일을 보내는 일은
	 * 다른 스레드에 맡긴다. 그래서 응답 내용과 시간으로는 가입한 주소인지 알 수 없다.
	 */
	public void forgot(String rawEmail, String clientAddress) {
		if (!mailer.isReady() || !links.isConfigured())
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "MAIL_NOT_CONFIGURED", "비밀번호 찾기는 아직 준비 중이에요.");
		String email = EmailRule.require(rawEmail, "email");
		limiter.acquire(MailRequestLimiter.Purpose.RESET, email, clientAddress);
		try {
			executor.execute(() -> sendResetLink(email));
		} catch (TaskRejectedException e) {
			log.warn("비밀번호 찾기 메일 대기열이 가득 차 보내지 못했습니다.");
		}
	}

	private void sendResetLink(String email) {
		try {
			EmailAuthMapper.Owner owner = mapper.findByEmail(email);
			if (owner == null || !owner.canReset()) return;
			String token = Secrets.token();
			LocalDateTime now = LocalDateTime.now();
			// 가장 최근 링크 하나만 살린다.
			mapper.invalidateTokens(owner.id(), now);
			mapper.insertToken(owner.id(), Secrets.sha256(token), now.plusMinutes(LINK_MINUTES), now);
			mailer.send(email, "[Fitroute] 비밀번호 다시 설정", resetText(token));
		} catch (MailDeliveryException e) {
			log.warn("비밀번호 재설정 메일을 보내지 못했습니다: {}", e.getMessage());
		} catch (RuntimeException e) {
			log.warn("비밀번호 재설정 메일 처리에 실패했습니다: {}", e.getClass().getSimpleName());
		}
	}

	private String resetText(String token) {
		return "아래 링크에서 새 비밀번호를 정해 주세요. 링크는 " + LINK_MINUTES + "분 동안 한 번만 쓸 수 있어요.\n\n"
				+ links.resetPassword(token) + "\n\n직접 요청하지 않았다면 이 메일은 지워 주세요. 비밀번호는 바뀌지 않아요.";
	}

	/** 링크가 아직 쓸 수 있는지(화면을 열 때). */
	public void check(String token) {
		usable(token, LocalDateTime.now());
	}

	/** 링크로 새 비밀번호를 정한다. 바꾼 회원 번호를 돌려준다. */
	@Transactional
	public long reset(String token, String newPassword) {
		LocalDateTime now = LocalDateTime.now();
		EmailAuthMapper.ResetToken link = usable(token, now);
		EmailAuthMapper.Owner owner = mapper.lockById(link.userId());
		if (owner == null || !owner.canReset() || mapper.consumeToken(link.id(), now) != 1) throw invalidLink();
		mapper.updatePassword(owner.id(), encoder.encode(newPassword));
		mapper.invalidateTokens(owner.id(), now);
		return owner.id();
	}

	/** 마이페이지 비밀번호 변경. 새 password_version 을 돌려준다(지금 세션을 이어 가는 데 쓴다). */
	@Transactional
	public int change(long userId, String currentPassword, String newPassword) {
		requireCurrent(mapper.lockById(userId), currentPassword);
		mapper.updatePassword(userId, encoder.encode(newPassword));
		mapper.invalidateTokens(userId, LocalDateTime.now());
		return mapper.passwordVersion(userId);
	}

	/**
	 * 현재 비밀번호가 맞는지만 본다(마이페이지 입력칸을 벗어날 때). 아무것도 바꾸지 않는다.
	 * 틀린 횟수가 많으면 429 (PasswordCheckLimiter).
	 */
	public void verifyCurrent(long userId, String currentPassword) {
		checkLimiter.acquire(userId);
		boolean isWrong = false;
		try {
			requireCurrent(mapper.findById(userId), currentPassword);
		} catch (ApiException e) {
			isWrong = MISMATCH.equals(e.getCode());
			throw e;
		} finally {
			if (!isWrong) checkLimiter.release(userId);
		}
	}

	private void requireCurrent(EmailAuthMapper.Owner owner, String currentPassword) {
		if (owner == null || !owner.active())
			throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.");
		if (!owner.hasPassword())
			throw new ApiException(HttpStatus.FORBIDDEN, "PASSWORD_NOT_SUPPORTED",
					"구글로 가입한 계정은 비밀번호가 없어 바꿀 수 없어요.");
		if (currentPassword.getBytes(StandardCharsets.UTF_8).length > 72
				|| !encoder.matches(currentPassword, owner.passwordHash())) {
			String message = "현재 비밀번호가 맞지 않아요.";
			throw new ApiException(HttpStatus.BAD_REQUEST, MISMATCH, message,
					List.of(new ErrorResponse.FieldError("currentPassword", message)));
		}
	}

	private EmailAuthMapper.ResetToken usable(String token, LocalDateTime now) {
		EmailAuthMapper.ResetToken link = mapper.findToken(Secrets.sha256(token));
		if (link == null || link.usedAt() != null || !link.expiresAt().isAfter(now)) throw invalidLink();
		EmailAuthMapper.Owner owner = mapper.findById(link.userId());
		if (owner == null || !owner.canReset()) throw invalidLink();
		return link;
	}

	private static ApiException invalidLink() {
		return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_RESET_TOKEN",
				"링크가 만료됐거나 이미 사용됐어요. 비밀번호 찾기를 다시 해 주세요.");
	}
}
