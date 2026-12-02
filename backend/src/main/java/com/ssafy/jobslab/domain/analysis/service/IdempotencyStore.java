package com.ssafy.jobslab.domain.analysis.service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.error.ApiException;

/**
 * POST /api/analyses 의 Idempotency-Key 를 서버 메모리에 24시간 기억한다.
 * 같은 사용자·같은 키면 처음 만든 스냅샷 id 를 돌려주고, 같은 키에 다른 기간을 보내면 409.
 * 서버를 다시 켜면 잊는다 (단일 서버·더블 클릭 방지 용도라 감수, 결정 기록 참고).
 */
@Component
public class IdempotencyStore {

	static final Duration TTL = Duration.ofHours(24);

	private record Entry(String requestHash, long snapshotId, Instant createdAt) {
	}

	private final Map<String, Entry> entries = new ConcurrentHashMap<>();

	/** 같은 키의 동시 요청은 한 번만 creator 를 실행한다 (compute 는 키 단위로 잠근다). */
	public long getOrCreate(long userId, String key, String requestHash, Supplier<Long> creator) {
		Instant now = Instant.now();
		entries.values().removeIf(e -> e.createdAt().plus(TTL).isBefore(now));
		Entry entry = entries.compute(userId + ":" + key, (k, existing) -> {
			if (existing != null) {
				return existing;
			}
			return new Entry(requestHash, creator.get(), now);
		});
		if (!entry.requestHash().equals(requestHash)) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED",
					"같은 Idempotency-Key 로 다른 기간을 요청했어요. 새 키로 다시 요청해 주세요.");
		}
		return entry.snapshotId();
	}

}
