package com.ssafy.jobslab.domain.auth.email;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.error.ApiException;

/**
 * 현재 비밀번호 확인 제한: 한 회원이 10분 안에 10번 틀리면 429. 로그인한 사람(또는 탈취한 세션)이
 * 확인 요청으로 비밀번호를 알아내지 못하게 한다. 기록은 메모리에 두며 서버 한 대를 가정한 것이다.
 */
@Component
public class PasswordCheckLimiter {

	static final int LIMIT = 10;
	static final Duration WINDOW = Duration.ofMinutes(10);

	private final Map<Long, Deque<Instant>> attempts = new HashMap<>();

	/** 확인하기 전에 한 번을 센다(동시에 보낸 요청도 넘지 못한다). 이미 LIMIT 번이면 429. */
	public synchronized void acquire(long userId) {
		Instant now = Instant.now();
		Deque<Instant> recent = attempts.computeIfAbsent(userId, id -> new ArrayDeque<>());
		while (!recent.isEmpty() && !recent.peekFirst().isAfter(now.minus(WINDOW))) recent.pollFirst();
		if (recent.size() >= LIMIT)
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "PASSWORD_CHECK_LIMIT",
					"확인 요청이 많아요. 잠시 뒤에 다시 시도해 주세요.");
		recent.addLast(now);
	}

	/** 틀린 것이 아니었으면 방금 센 한 번을 되돌린다. */
	public synchronized void release(long userId) {
		Deque<Instant> recent = attempts.get(userId);
		if (recent == null) return;
		recent.pollLast();
		if (recent.isEmpty()) attempts.remove(userId);
	}
}
