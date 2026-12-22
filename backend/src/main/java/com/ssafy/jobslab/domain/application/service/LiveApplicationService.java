package com.ssafy.jobslab.domain.application.service;

import static com.ssafy.jobslab.domain.application.service.ApplicationService.applicationNotFound;
import static com.ssafy.jobslab.domain.application.service.ApplicationService.blankToNull;
import static com.ssafy.jobslab.domain.application.service.ApplicationService.parseAppliedAt;
import static com.ssafy.jobslab.domain.application.service.ApplicationService.parseStatus;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationItem;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.LiveCopy;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.PutRequest;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.Saved;
import com.ssafy.jobslab.domain.application.mapper.ApplicationMapper;
import com.ssafy.jobslab.domain.posting.service.LivePostingService;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;

/**
 * 실시간 공공기관 공고의 지원 상태(live_application, 12/22). 값 검사·잠금·격리 수준은 {@link ApplicationService} 와 같다.
 * <p>
 * 실시간 공고는 job_posting 에 없고 마감되면 공공데이터 목록에서 빠진다. 그래서 처음 남길 때 상세까지 사본으로 저장하고,
 * 그 뒤 읽기·바꾸기·지우기는 외부 목록을 보지 않는다. 지원 상태는 점수·AI 에 쓰지 않는다.
 */
@Service
public class LiveApplicationService {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final ApplicationMapper mapper;
	private final AnalysisInputLock userLock;
	private final LivePostingService live;
	private final ObjectMapper json;
	private final Clock clock;

	@Autowired
	public LiveApplicationService(ApplicationMapper mapper, AnalysisInputLock userLock, LivePostingService live, ObjectMapper json) {
		this(mapper, userLock, live, json, Clock.system(SEOUL));
	}

	/** 테스트에서 저장 시각과 마감 판단 날짜를 고정하려고 Clock 을 받는다. */
	LiveApplicationService(ApplicationMapper mapper, AnalysisInputLock userLock, LivePostingService live, ObjectMapper json,
			Clock clock) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.live = live;
		this.json = json;
		this.clock = clock;
	}

	@Transactional(readOnly = true)
	public ApplicationItem get(long userId, long livePostingId) {
		return mapper.findByLivePosting(userId, livePostingId)
				.map(row -> ApplicationService.item(row, LocalDate.now(clock)))
				.orElseThrow(ApplicationService::applicationNotFound);
	}

	/**
	 * 저장하기 전에 트랜잭션 밖에서 부른다(외부 호출 동안 DB 연결을 잡지 않는다). 값을 먼저 검사하고, 처음 남기는 것이면 복사할 공고를 찾는다(이미 있으면 null).
	 * 지금 목록의 내용을 쓰고, 목록에서 빠졌거나 받아 올 수 없으면 내 관심 공고 사본을 쓴다.
	 */
	public LiveCopy prepare(long userId, long livePostingId, PutRequest request) {
		parseAppliedAt(request.appliedAt(), parseStatus(request.status()));
		if (mapper.findByLivePosting(userId, livePostingId).isPresent()) {
			return null;
		}
		ApiException unavailable = null;
		try {
			PublicRecruitment posting = live.lookup(livePostingId).posting();
			if (posting != null) {
				return new LiveCopy(clip(posting.title()), clip(posting.institution()), posting.endDate(),
						json.writeValueAsString(posting));
			}
		} catch (ApiException e) {
			unavailable = e;
		}
		Optional<LiveCopy> saved = mapper.findScrapCopy(userId, livePostingId);
		if (saved.isPresent()) {
			return saved.get();
		}
		throw unavailable != null ? unavailable : postingNotFound();
	}

	/** 지원 상태를 저장한다(없으면 copy 와 함께 만들고 있으면 상태·메모·지원일을 통째로 바꾼다). */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public Saved put(long userId, long livePostingId, PutRequest request, LiveCopy copy) {
		String status = parseStatus(request.status());
		LocalDate appliedOn = parseAppliedAt(request.appliedAt(), status);
		String memo = blankToNull(request.memo());
		LocalDateTime appliedAt = appliedOn == null ? null : appliedOn.atStartOfDay();

		userLock.lock(userId);
		LocalDateTime now = LocalDateTime.now(clock);
		Optional<Long> existing = mapper.lockLiveApplication(userId, livePostingId);
		if (existing.isPresent()) {
			mapper.updateLiveApplication(existing.get(), userId, status, memo, appliedAt, now);
		} else {
			// prepare 뒤 잠그기 전에 다른 요청이 지운 경우만 copy 가 없다. 다시 저장하면 새로 만들어진다.
			if (copy == null) {
				throw applicationNotFound();
			}
			mapper.insertLiveApplication(userId, livePostingId, copy, status, memo, appliedAt, now);
		}
		return new Saved(existing.isEmpty(), get(userId, livePostingId));
	}

	/** 지원 상태를 지운다. 이미 없어도 204 다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void delete(long userId, long livePostingId) {
		userLock.lock(userId);
		mapper.deleteLiveApplication(userId, livePostingId);
	}

	/** title·company 칸은 255자다. */
	private static String clip(String text) {
		String value = text == null ? "" : text;
		return value.length() > 255 ? value.substring(0, 255) : value;
	}

	private static ApiException postingNotFound() {
		return ApiException.notFound("LIVE_POSTING_NOT_FOUND",
				"지금은 채용 목록에 없는 공고예요. 마감됐거나 내려갔을 수 있어요.");
	}

}
