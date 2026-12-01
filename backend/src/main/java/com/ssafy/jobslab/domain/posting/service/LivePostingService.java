package com.ssafy.jobslab.domain.posting.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.domain.posting.dto.LivePostingResponse;
import com.ssafy.jobslab.global.client.publicdata.PublicDataException;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitmentClient;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실시간 공공기관 공고 (JL03, API 명세 2.8).
 *
 * <ul>
 * <li>정보통신(NCS R600020) 진행 중 공고 전체를 10분 동안 메모리에 둔다. 키워드는 그 안에서 거른다.
 * 키워드마다 외부를 부르지 않아서 호출 한도를 아낀다.</li>
 * <li>외부 호출이 실패하면 마지막 성공 데이터를 {@code stale=true} 로 준다.</li>
 * <li>성공한 적이 한 번도 없으면 503 LIVE_POSTINGS_UNAVAILABLE.</li>
 * </ul>
 */
@Service
public class LivePostingService {

	static final Duration CACHE_TTL = Duration.ofMinutes(10);

	private static final Logger log = LoggerFactory.getLogger(LivePostingService.class);

	private final PublicRecruitmentClient client;
	private final Clock clock;

	private Snapshot snapshot;

	@Autowired
	public LivePostingService(PublicRecruitmentClient client) {
		this(client, Clock.systemDefaultZone());
	}

	LivePostingService(PublicRecruitmentClient client, Clock clock) {
		this.client = client;
		this.clock = clock;
	}

	public LivePostingResponse getLivePostings(String keyword) {
		Snapshot current = loadSnapshot();
		String needle = keyword == null ? "" : keyword.strip().toLowerCase(Locale.ROOT);
		List<PublicRecruitment> content = current.postings().stream()
				.filter(p -> needle.isEmpty() || contains(p.title(), needle) || contains(p.institution(), needle))
				.sorted(Comparator.comparing(PublicRecruitment::endDate, Comparator.nullsLast(Comparator.<LocalDate>naturalOrder())))
				.toList();
		return new LivePostingResponse(content, LocalDateTime.ofInstant(current.fetchedAt(), clock.getZone()), current.stale());
	}

	/** 동시에 여러 요청이 와도 외부 호출은 한 번만 하도록 synchronized 로 묶는다. */
	private synchronized Snapshot loadSnapshot() {
		Instant now = clock.instant();
		if (snapshot != null && !snapshot.stale() && now.isBefore(snapshot.fetchedAt().plus(CACHE_TTL))) {
			return snapshot;
		}
		if (snapshot != null && snapshot.stale() && now.isBefore(snapshot.retryAfter())) {
			return snapshot;
		}
		try {
			snapshot = new Snapshot(client.fetchOngoing(), now, false, now);
			return snapshot;
		} catch (PublicDataException e) {
			log.warn("실시간 공고 갱신 실패: {}", e.getMessage());
			if (snapshot == null) {
				throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LIVE_POSTINGS_UNAVAILABLE",
						"공공기관 채용정보를 지금 불러올 수 없어요. 잠시 후 다시 시도해 주세요.");
			}
			// 실패 직후 요청마다 다시 부르지 않도록 1분은 이전 데이터를 그대로 준다.
			snapshot = new Snapshot(snapshot.postings(), snapshot.fetchedAt(), true, now.plus(Duration.ofMinutes(1)));
			return snapshot;
		}
	}

	private static boolean contains(String text, String needle) {
		return text != null && text.toLowerCase(Locale.ROOT).contains(needle);
	}

	private record Snapshot(List<PublicRecruitment> postings, Instant fetchedAt, boolean stale, Instant retryAfter) {
	}

}
