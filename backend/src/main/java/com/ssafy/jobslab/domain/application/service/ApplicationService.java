package com.ssafy.jobslab.domain.application.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationItem;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationRow;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.PutRequest;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.Saved;
import com.ssafy.jobslab.domain.application.mapper.ApplicationMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL19 공고마다 내 지원 상태와 메모를 저장·수정·삭제하고 상태별로 보는 쪽 (WD-04, 회원 전용).
 * <p>
 * 지원 상태는 S-20 "내 공고 관리"와 S-21 "지원 현황"에 표시만 한다. 분석·AI·공유 코드는 application 을 읽지 않는다
 * (ApplicationIsolationTest 가 허용 목록으로 지킨다). 서버는 어디에도 외부 호출을 하지 않는다.
 * <p>
 * 한 사람이 한 공고에 1건이다(UNIQUE user_id, posting_id). PUT 은 있으면 바꾸고 없으면 만드는 upsert 다.
 * 변경 요청(PUT·DELETE)은 users 행을 FOR UPDATE 로 잠그고 ACTIVE 를 다시 확인한다(AnalysisInputLock, 팔로우·탈퇴·GitHub 링크와 같은 방식).
 * 그래서 (1) 같은 사람이 같은 공고에 동시에 PUT 해도 한 줄씩 차례로 처리되어 UNIQUE 충돌(500)이 없고, (2) 탈퇴와 겹치면 탈퇴가 끝난 뒤
 * 401 이라 지워진 회원의 행이 되살아나지 않는다(탈퇴 처리 WithdrawalService 도 users 를 먼저 잠근다). 잠그는 행은 users 하나뿐이고 그 뒤에
 * application 행만 만지므로 거꾸로 잡는 곳이 없다. 변경 요청은 잠근 뒤의 값을 봐야 하므로 READ_COMMITTED 다(MySQL 기본 REPEATABLE READ 는
 * 먼저 읽은 스냅샷을 끝까지 쓴다. 공유·팀·GitHub 링크와 같은 이유).
 * <p>
 * 공고 FK 에 ON DELETE 가 없어서 지원 상태가 걸린 공고는 운영자가 지울 수 없다(409 POSTING_IN_USE, 이인지의 AdminPostingService).
 * 반대로 PUT 이 공고를 확인한 직후 운영자가 그 공고를 지우면 INSERT 의 FK 검사가 실패한다. 그때는 500 이 아니라 404 POSTING_NOT_FOUND 로 답한다.
 */
@Service
@Transactional
public class ApplicationService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	/** DATETIME 이 받는 범위(MySQL 은 1000년 이후)보다 좁게 잡은 지원일 범위. 틀린 연도가 500 이 되지 않게 한다. */
	static final LocalDate APPLIED_MIN = LocalDate.of(2000, 1, 1);
	static final LocalDate APPLIED_MAX = LocalDate.of(2100, 12, 31);

	private final ApplicationMapper mapper;
	private final AnalysisInputLock userLock;
	private final Clock clock;

	@Autowired
	public ApplicationService(ApplicationMapper mapper, AnalysisInputLock userLock) {
		this(mapper, userLock, Clock.system(SEOUL));
	}

	/** 테스트에서 오늘 날짜와 저장 시각을 고정하려고 Clock 을 받는다. */
	ApplicationService(ApplicationMapper mapper, AnalysisInputLock userLock, Clock clock) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.clock = clock;
	}

	/**
	 * 이 공고에 내가 남긴 지원 상태. 없으면 404 APPLICATION_NOT_FOUND, 공고가 없으면 404 POSTING_NOT_FOUND.
	 * (분석의 "최신 분석 없음" 404 ANALYSIS_NOT_FOUND 와 같이, 없음은 404 로 답한다.)
	 */
	@Transactional(readOnly = true)
	public ApplicationItem get(long userId, long postingId) {
		Optional<ApplicationRow> row = mapper.findByPosting(userId, postingId);
		if (row.isEmpty()) {
			throw mapper.postingExists(postingId) ? applicationNotFound() : postingNotFound();
		}
		return item(row.get());
	}

	/**
	 * 지원 상태를 저장한다(없으면 만들고 있으면 통째로 바꾼다). 값 검사가 먼저다: 400 INVALID_STATUS·INVALID_APPLIED_AT,
	 * 메모 500자 초과는 컨트롤러에서 400 VALIDATION_FAILED. 없는 공고는 404 POSTING_NOT_FOUND, 탈퇴 처리가 끝난 회원은 401 UNAUTHORIZED.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public Saved put(long userId, long postingId, PutRequest request) {
		String status = parseStatus(request.status());
		LocalDate appliedOn = parseAppliedAt(request.appliedAt(), status);
		String memo = blankToNull(request.memo());
		LocalDateTime appliedAt = appliedOn == null ? null : appliedOn.atStartOfDay();

		userLock.lock(userId);
		if (!mapper.postingExists(postingId)) {
			throw postingNotFound();
		}
		LocalDateTime now = LocalDateTime.now(clock);
		boolean created;
		try {
			Optional<Long> existing = mapper.lockApplication(userId, postingId);
			if (existing.isPresent()) {
				mapper.updateApplication(existing.get(), userId, status, memo, appliedAt, now);
				created = false;
			} else {
				mapper.insertApplication(userId, postingId, status, memo, appliedAt, now);
				created = true;
			}
		} catch (DataIntegrityViolationException e) {
			// users 를 잠가 같은 사람의 UNIQUE 충돌은 없다. 남은 원인은 확인 직후 공고가 지워진 FK 오류뿐이다.
			if (!mapper.postingExists(postingId)) {
				throw postingNotFound();
			}
			throw e;
		}
		return new Saved(created, item(mapper.findByPosting(userId, postingId).orElseThrow()));
	}

	/**
	 * 지원 상태를 지운다. 이미 없어도(없는 공고여도) 204 다. 두 번 눌러도 같은 결과가 되도록 한다(팔로우 취소와 같다).
	 * 공고가 사라져도 같은 요청이 같은 답을 받는다. 탈퇴 처리가 끝난 회원은 401 이다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void delete(long userId, long postingId) {
		userLock.lock(userId);
		mapper.deleteApplication(userId, postingId);
	}

	/** 내 지원 상태 목록, 수정이 최근인 순서. status 를 주면 그 상태만(비어 있으면 전부). 400 INVALID_PAGE·INVALID_STATUS. */
	@Transactional(readOnly = true)
	public PageResponse<ApplicationItem> list(long userId, String status, int page, int size) {
		return list(userId, status, page, size, false);
	}

	/**
	 * includeLive 면 실시간 공공기관 공고의 지원 상태도 같은 순서로 섞어 SQL 에서 쪽을 나눈다(12/22). 그 항목은 postingId 가 null 이고
	 * livePostingId 가 있다. 기본값이 false 인 것은 postingId 를 늘 있다고 보는 옛 화면이 깨지지 않게 하려는 것이다.
	 */
	@Transactional(readOnly = true)
	public PageResponse<ApplicationItem> list(long userId, String status, int page, int size, boolean includeLive) {
		if (page < 0 || size < 1 || size > ApplicationDtos.MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw badRequest("INVALID_PAGE", "page 는 0 이상, size 는 1~" + ApplicationDtos.MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		String filter = status == null || status.isBlank() ? null : status;
		if (filter != null && !ApplicationDtos.STATUSES.contains(filter)) {
			throw invalidStatus();
		}
		List<ApplicationRow> rows = includeLive ? mapper.findPageWithLive(userId, filter, page * size, size)
				: mapper.findPage(userId, filter, page * size, size);
		long total = mapper.countByUser(userId, filter) + (includeLive ? mapper.countLiveByUser(userId, filter) : 0);
		return new PageResponse<>(rows.stream().map(this::item).toList(), page, size, total);
	}

	private ApplicationItem item(ApplicationRow r) {
		return item(r, LocalDate.now(clock));
	}

	static ApplicationItem item(ApplicationRow r, LocalDate today) {
		boolean expired = r.expiresAt() != null && r.expiresAt().isBefore(today);
		LocalDate appliedAt = r.appliedAt() == null ? null : r.appliedAt().toLocalDate();
		return new ApplicationItem(r.id(), r.postingId(), r.title(), r.company(), r.expiresAt(), expired, r.status(), r.memo(),
				appliedAt, r.updatedAt(), r.livePostingId());
	}

	/** 다섯 값 중 하나(대문자 그대로)만 받는다. 없거나 비었거나 다른 값이면 400 INVALID_STATUS. */
	static String parseStatus(String status) {
		if (status == null || !ApplicationDtos.STATUSES.contains(status)) {
			throw invalidStatus();
		}
		return status;
	}

	/**
	 * 지원일은 yyyy-MM-dd 날짜만 받는다(없거나 비어 있으면 없음). 아직 지원하지 않은 PLANNED 에는 지원일을 둘 수 없다.
	 * 서버가 지원일을 대신 채우지 않는다(안 보내면 비운다). 2000-01-01 ~ 2100-12-31 밖이면 거부한다.
	 */
	static LocalDate parseAppliedAt(String text, String status) {
		if (text == null || text.isBlank()) {
			return null;
		}
		LocalDate date;
		try {
			date = LocalDate.parse(text.strip());
		} catch (DateTimeParseException e) {
			throw appliedAtError("지원일은 yyyy-MM-dd 날짜로 주세요.");
		}
		if (date.isBefore(APPLIED_MIN) || date.isAfter(APPLIED_MAX)) {
			throw appliedAtError("지원일은 2000-01-01부터 2100-12-31 사이로 주세요.");
		}
		if (ApplicationDtos.PLANNED.equals(status)) {
			throw appliedAtError("지원 예정 상태에는 지원일을 적을 수 없어요.");
		}
		return date;
	}

	static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

	private static ApiException invalidStatus() {
		return badRequest("INVALID_STATUS", "status 는 " + String.join("·", ApplicationDtos.STATUSES) + " 중 하나로 주세요.");
	}

	private static ApiException appliedAtError(String message) {
		return badRequest("INVALID_APPLIED_AT", message);
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

	private static ApiException postingNotFound() {
		return ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요.");
	}

	static ApiException applicationNotFound() {
		return ApiException.notFound("APPLICATION_NOT_FOUND", "이 공고에 남긴 지원 상태가 없어요.");
	}

}
