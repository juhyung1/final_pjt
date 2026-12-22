package com.ssafy.jobslab.domain.posting.service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.domain.posting.dto.LivePostingItem;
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
 * 키워드마다 외부를 부르지 않아서 공공데이터포털 일일 호출 한도를 아낀다.</li>
 * <li>외부 호출이 실패하면 1분 동안은 다시 부르지 않는다. 그동안은 마지막 성공 데이터를 {@code stale=true} 로 주고,
 * 성공한 적이 한 번도 없으면 바로 503 LIVE_POSTINGS_UNAVAILABLE 을 준다.</li>
 * <li>{@code fetchedAt} 은 서버 시간대와 관계없이 서울 시각이다 (API 명세 1절 시간 규칙).</li>
 * </ul>
 */
@Service
public class LivePostingService {

	static final Duration CACHE_TTL = Duration.ofMinutes(10);
	static final Duration FAILURE_BACKOFF = Duration.ofMinutes(1);
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private static final Logger log = LoggerFactory.getLogger(LivePostingService.class);

	private final PublicRecruitmentClient client;
	private final Clock clock;

	// 아래 세 값은 synchronized 메서드 안에서만 읽고 쓴다.
	private List<PublicRecruitment> lastPostings;
	private Instant lastFetchedAt;
	private Instant retryAfter;

	@Autowired
	public LivePostingService(PublicRecruitmentClient client) {
		this(client, Clock.systemUTC());
	}

	LivePostingService(PublicRecruitmentClient client, Clock clock) {
		this.client = client;
		this.clock = clock;
	}

	public LivePostingResponse getLivePostings(String keyword) {
		Snapshot current = loadSnapshot();
		String needle = keyword == null ? "" : keyword.strip().toLowerCase(Locale.ROOT);
		List<LivePostingItem> content = current.postings().stream()
				.filter(p -> needle.isEmpty() || contains(p.title(), needle) || contains(p.institution(), needle))
				.sorted(Comparator.comparing(PublicRecruitment::endDate,
						Comparator.nullsLast(Comparator.<LocalDate>naturalOrder())))
				.map(LivePostingService::toItem)
				.toList();
		return new LivePostingResponse(content, seoulTime(current.fetchedAt()), current.stale());
	}

	/**
	 * 상세·관심 저장이 쓰는 한 건 찾기. 목록과 같은 캐시를 본다. 받은 목록에 없으면 posting 이 null 이고,
	 * 한 번도 받지 못했으면 503 LIVE_POSTINGS_UNAVAILABLE. 외부 호출이 걸릴 수 있어 DB 트랜잭션 밖에서 부른다.
	 */
	public Lookup lookup(long id) {
		Snapshot current = loadSnapshot();
		PublicRecruitment found = current.postings().stream().filter(p -> p.id() == id).findFirst().orElse(null);
		return new Lookup(found, seoulTime(current.fetchedAt()), current.stale());
	}

	public record Lookup(PublicRecruitment posting, LocalDateTime fetchedAt, boolean stale) {
	}

	private static LocalDateTime seoulTime(Instant instant) {
		return LocalDateTime.ofInstant(instant, SEOUL).truncatedTo(ChronoUnit.SECONDS);
	}

	/** 동시에 여러 요청이 와도 외부 호출은 한 번만 하도록 synchronized 로 묶는다. */
	private synchronized Snapshot loadSnapshot() {
		Instant now = clock.instant();
		boolean failing = retryAfter != null;
		if (!failing && lastFetchedAt != null && now.isBefore(lastFetchedAt.plus(CACHE_TTL))) {
			return new Snapshot(lastPostings, lastFetchedAt, false);
		}
		if (failing && now.isBefore(retryAfter)) {
			return staleOrUnavailable();
		}
		try {
			lastPostings = client.fetchOngoing();
			lastFetchedAt = now;
			retryAfter = null;
			return new Snapshot(lastPostings, lastFetchedAt, false);
		} catch (PublicDataException e) {
			log.warn("실시간 공고 갱신 실패: {}", e.getMessage());
			retryAfter = now.plus(FAILURE_BACKOFF);
			return staleOrUnavailable();
		}
	}

	private Snapshot staleOrUnavailable() {
		if (lastFetchedAt == null) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "LIVE_POSTINGS_UNAVAILABLE",
					"공공기관 채용정보를 지금 불러올 수 없어요. 잠시 후 다시 시도해 주세요.");
		}
		return new Snapshot(lastPostings, lastFetchedAt, true);
	}

	private static LivePostingItem toItem(PublicRecruitment p) {
		return new LivePostingItem(p.id(), p.title(), p.institution(), splitList(p.hireTypes()), p.recruitType(),
				splitList(p.regions()), p.startDate(), p.endDate(), p.sourceUrl(), false, null);
	}

	/** 공공데이터는 여러 값을 "정규직,무기계약직" 처럼 쉼표로 이어 준다. */
	static List<String> splitList(String joined) {
		if (joined == null || joined.isBlank()) {
			return List.of();
		}
		return Arrays.stream(joined.split(",")).map(String::strip).filter(s -> !s.isEmpty()).toList();
	}

	private static boolean contains(String text, String needle) {
		return text != null && text.toLowerCase(Locale.ROOT).contains(needle);
	}

	private record Snapshot(List<PublicRecruitment> postings, Instant fetchedAt, boolean stale) {
	}

}
