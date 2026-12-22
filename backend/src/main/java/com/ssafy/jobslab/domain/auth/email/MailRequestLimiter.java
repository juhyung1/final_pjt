package com.ssafy.jobslab.domain.auth.email;

import java.time.LocalDateTime;

import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.client.mail.MailProperties;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 메일 요청 횟수 제한: 같은 주소는 60초에 한 번·1시간에 5번, 같은 접속 주소는 1시간에 정해진 수까지.
 * 가입하지 않은 주소도 똑같이 세므로 제한 응답으로 가입 여부를 알 수 없다.
 * 이메일은 해시로, 접속 주소는 서버가 뜰 때마다 새로 만드는 값을 섞은 해시로 저장하고 하루가 지나면 지운다.
 * 세고 기록하는 사이를 잠그는 것은 서버 한 대를 가정한 것이다.
 */
@Component
public class MailRequestLimiter {

	public enum Purpose { SIGNUP, RESET }

	public static final int COOLDOWN_SECONDS = 60;
	static final int EMAIL_HOURLY_LIMIT = 5;

	private final EmailAuthMapper mapper;
	private final int clientHourlyLimit;
	private final String clientSalt = Secrets.token();

	public MailRequestLimiter(EmailAuthMapper mapper, MailProperties properties) {
		this.mapper = mapper;
		this.clientHourlyLimit = properties.clientHourlyLimit();
	}

	/** 보낼 수 있으면 기록하고 끝난다. 아니면 429. email 은 정리한(소문자) 주소. */
	public synchronized void acquire(Purpose purpose, String email, String clientAddress) {
		LocalDateTime now = LocalDateTime.now();
		String emailHash = Secrets.sha256(email);
		String clientHash = Secrets.sha256(clientSalt + clientAddress);
		if (mapper.countByEmail(purpose.name(), emailHash, now.minusSeconds(COOLDOWN_SECONDS)) > 0)
			throw limited("MAIL_COOLDOWN", "방금 보냈어요. 1분 뒤에 다시 시도해 주세요.");
		if (mapper.countByEmail(purpose.name(), emailHash, now.minusHours(1)) >= EMAIL_HOURLY_LIMIT)
			throw limited("MAIL_LIMIT", "같은 이메일로 너무 많이 요청했어요. 1시간 뒤에 다시 시도해 주세요.");
		if (mapper.countByClient(clientHash, now.minusHours(1)) >= clientHourlyLimit)
			throw limited("MAIL_LIMIT", "요청이 많아요. 잠시 뒤에 다시 시도해 주세요.");
		mapper.insertRequest(purpose.name(), emailHash, clientHash, now);
	}

	/** 하루 지난 요청 기록, 시간이 지난 인증 번호·링크를 지운다. */
	@Scheduled(fixedDelay = 3_600_000, initialDelay = 60_000)
	public void deleteOld() {
		LocalDateTime now = LocalDateTime.now();
		mapper.deleteRequestsBefore(now.minusDays(1));
		mapper.deleteCodesBefore(now);
		mapper.deleteTokensBefore(now);
	}

	private static ApiException limited(String code, String message) {
		return new ApiException(HttpStatus.TOO_MANY_REQUESTS, code, message);
	}
}
