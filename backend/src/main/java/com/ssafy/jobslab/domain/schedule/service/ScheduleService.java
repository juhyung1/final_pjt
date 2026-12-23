package com.ssafy.jobslab.domain.schedule.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.regex.Pattern;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.PostingDeadline;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleItem;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleListResponse;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleRow;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleWrite;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.WriteRequest;
import com.ssafy.jobslab.domain.schedule.mapper.ScheduleMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL20 내 일정을 만들고 바꾸고 지우고 날짜 범위로 보는 쪽 (WD-05, 회원 전용).
 * <p>
 * 일정은 S-34 에만 보인다. 분석·AI·공유·홈 코드는 user_schedule 을 읽지 않는다(ScheduleIsolationTest 가 허용 목록으로 지킨다).
 * 서버는 어디에도 외부 호출을 하지 않는다. 마감 D-1 알림(이인지)은 나중에 이 테이블의 날짜를 따로 읽는다.
 * <p>
 * 변경 요청(POST·PATCH·DELETE)은 users 행을 FOR UPDATE 로 잠그고 ACTIVE 를 다시 확인한다(AnalysisInputLock, 팔로우·탈퇴·지원 상태와 같은 방식).
 * 그래서 (1) 탈퇴와 겹치면 탈퇴가 끝난 뒤 401 이라 지워진 회원의 일정이 되살아나지 않고(탈퇴 처리 WithdrawalService 도 users 를 먼저 잠근다),
 * (2) 같은 사람이 동시에 만들어도 한 줄씩 차례로 처리되어 개수 한도(500)를 넘지 않는다. 잠그는 행은 users 하나와 내 일정 행 하나라
 * 거꾸로 잡는 곳이 없다. 변경 요청은 잠근 뒤의 값을 봐야 하므로 READ_COMMITTED 다(MySQL 기본 REPEATABLE READ 는 먼저 읽은 스냅샷을 끝까지 쓴다).
 * 운영자의 공고 수정에 맞춘 자동 일정 갱신(syncScrapDeadlines)은 공고 수정이 커밋된 뒤 따로 돌며, 같은 순서(users → 공고)를 지킨다.
 * <p>
 * 공고 FK 에 ON DELETE 가 없어서 일정에 연결된 공고는 운영자가 지울 수 없다(409 POSTING_IN_USE, AdminPostingService).
 * 반대로 만들기·바꾸기가 공고를 확인한 직후 운영자가 그 공고를 지우면 FK 검사가 실패한다. 그때는 500 이 아니라 404 POSTING_NOT_FOUND 로 답한다.
 * 일정의 날짜·시각은 시간대가 없는 그대로의 값이다(서버가 서울 시각으로 바꾸지 않는다). 서울 시각은 만든·바꾼 시각에만 쓴다.
 */
@Service
@Transactional
public class ScheduleService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	/** 일정 시각은 "HH:mm" 만 받는다(00:00~23:59). 초는 받지 않는다. */
	private static final Pattern TIME = Pattern.compile("^([01]\\d|2[0-3]):([0-5]\\d)$");
	private static final DateTimeFormatter TIME_TEXT = DateTimeFormatter.ofPattern("HH:mm");

	private final ScheduleMapper mapper;
	private final AnalysisInputLock userLock;
	private final Clock clock;

	@Autowired
	public ScheduleService(ScheduleMapper mapper, AnalysisInputLock userLock) {
		this(mapper, userLock, Clock.system(SEOUL));
	}

	/** 테스트에서 저장 시각을 고정하려고 Clock 을 받는다. */
	ScheduleService(ScheduleMapper mapper, AnalysisInputLock userLock, Clock clock) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.clock = clock;
	}

	/**
	 * from~to(둘 다 포함) 날짜의 내 일정. 날짜, 시각(미정이 먼저), id 순서다.
	 * from·to 가 없거나 날짜가 아니거나 from 이 to 보다 늦거나 366일을 넘거나 2000~2100년 밖이면 400 INVALID_DATE_RANGE.
	 */
	@Transactional(readOnly = true)
	public ScheduleListResponse list(long userId, String from, String to) {
		LocalDate start = parseRangeDate(from, "from");
		LocalDate end = parseRangeDate(to, "to");
		if (start.isAfter(end)) {
			throw rangeError("from 은 to 보다 늦을 수 없어요.");
		}
		if (ChronoUnit.DAYS.between(start, end) + 1 > ScheduleDtos.MAX_RANGE_DAYS) {
			throw rangeError("한 번에 " + ScheduleDtos.MAX_RANGE_DAYS + "일까지만 볼 수 있어요.");
		}
		return new ScheduleListResponse(mapper.findRange(userId, start, end).stream().map(ScheduleService::item).toList());
	}

	/**
	 * 일정을 만든다. 값 검사가 먼저다: 400 INVALID_SCHEDULE_TYPE·INVALID_SCHEDULE_DATE·INVALID_SCHEDULE_TIME,
	 * 제목·메모는 컨트롤러에서 400 VALIDATION_FAILED. 없는 공고는 404 POSTING_NOT_FOUND, 이미 500건이면 409 SCHEDULE_LIMIT,
	 * 탈퇴 처리가 끝난 회원은 401 UNAUTHORIZED.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public ScheduleItem create(long userId, WriteRequest request) {
		Parsed parsed = parse(request);
		if (request.postingId() != null && request.livePostingId() != null) {
			throw badRequest("VALIDATION_FAILED", "일정에는 공고를 하나만 연결할 수 있어요.");
		}
		userLock.lock(userId);
		requirePosting(parsed.postingId());
		Long livePostingId = request.livePostingId();
		if (livePostingId != null && !mapper.ownsLivePosting(userId, livePostingId)) {
			throw postingNotFound();
		}
		if (mapper.countByUser(userId) >= ScheduleDtos.MAX_PER_USER) {
			throw new ApiException(HttpStatus.CONFLICT, "SCHEDULE_LIMIT",
					"일정은 " + ScheduleDtos.MAX_PER_USER + "개까지 만들 수 있어요. 지난 일정을 지운 뒤 다시 만들어 주세요.");
		}
		ScheduleWrite write = new ScheduleWrite(userId, parsed.postingId(), livePostingId, parsed.type(), parsed.title(), parsed.date(), parsed.time(),
				parsed.memo(), LocalDateTime.now(clock));
		try {
			mapper.insertSchedule(write);
		} catch (DataIntegrityViolationException e) {
			throw postingGoneOrRethrow(parsed.postingId(), e);
		}
		return item(mapper.findOne(write.getId(), userId).orElseThrow());
	}

	/**
	 * 스크랩이 공고 마감일을 내 일정에 넣는다 (WT-07). 스크랩 저장과 같은 트랜잭션에 합류하고 회원 잠금은 스크랩 쪽이 이미 잡았다.
	 * 마감일이 없거나(상시채용) 이미 지났거나 일정 날짜 범위 밖이거나, 같은 공고의 마감 일정이 이미 있거나(직접 만든 것 포함),
	 * 일정이 회원당 한도면 넣지 않는다. 제목 규칙은 {@link ScrapDeadlineTitle} 에 있다.
	 * @return 새로 넣었으면 true
	 */
	public boolean addScrapDeadline(long userId, long postingId, String company, String postingTitle, LocalDate expiresAt) {
		if (!isUpcoming(expiresAt)) {
			return false;
		}
		if (mapper.countDeadlines(userId, postingId) > 0 || mapper.countByUser(userId) >= ScheduleDtos.MAX_PER_USER) {
			return false;
		}
		mapper.insertScrapDeadline(userId, postingId, ScrapDeadlineTitle.of(company, postingTitle), expiresAt, LocalDateTime.now(clock));
		return true;
	}

	/**
	 * 운영자가 공고의 제목·회사·마감일을 바꾼 뒤, 그 공고를 저장한 회원들의 자동 마감 일정(source='SCRAP')을 맞춘다 (WT-07).
	 * 직접 만들거나 고친 일정은 바꾸지 않는다. 회원 수와 관계없이 문장 수가 같다.
	 * <p>
	 * 공고 수정이 커밋된 뒤 새 트랜잭션에서 돈다(ScrapDeadlineSyncListener). 저장한 회원의 users 행을 먼저 잠가 저장 취소·일정 변경과
	 * 차례를 맞추고, 그 뒤에 공고의 지금 값을 읽는다. 그래서 수정이 연달아 와도 마지막 값으로 맞는다. 옛 값으로 저장한 회원은
	 * 공고 행의 FK 잠금 때문에 수정보다 먼저 커밋되어 잠금 목록에 들고, 그 뒤에 저장하는 회원은 새 값으로 자기 일정을 만든다.
	 * 지우기·옮기기·만들기 모두 잠근 회원에게만 한다. 잠그지 않은 회원은 그 뒤에 더 새로운 값으로 저장했거나 취소하는 중일 수 있다.
	 * <ul>
	 * <li>새 마감일이 없거나(상시채용) 일정 날짜 범위 밖이면 자동 일정을 지운다.</li>
	 * <li>그 밖에는 날짜와 제목을 새 값으로 바꾼다. 지난 날짜여도 옮긴다(시간이 지나 마감된 일정이 남는 것과 같다).</li>
	 * <li>전에는 저장해도 일정이 생기지 않던 공고(상시채용·지난 마감)가 오늘 이후 마감이 되면, 저장한 회원에게 저장 때와 같은 규칙으로
	 * 새로 만든다. 마감이 남아 있던 공고의 날짜만 옮길 때는 만들지 않는다(회원이 지운 일정을 되살리지 않는다).</li>
	 * </ul>
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.READ_COMMITTED)
	public void syncScrapDeadlines(long postingId, LocalDate oldExpiresAt) {
		List<Long> savers = mapper.lockSavers(postingId);
		if (savers.isEmpty()) {
			return;
		}
		PostingDeadline posting = mapper.findPostingDeadline(postingId).orElse(null);
		if (posting == null) {
			return;
		}
		LocalDate expiresAt = posting.expiresAt();
		if (!isScheduleDate(expiresAt)) {
			mapper.deleteScrapDeadlinesByPosting(postingId, savers);
			return;
		}
		String title = ScrapDeadlineTitle.of(posting.company(), posting.title());
		LocalDateTime now = LocalDateTime.now(clock);
		mapper.updateScrapDeadlines(postingId, savers, title, expiresAt, now);
		if (!isUpcoming(oldExpiresAt) && isUpcoming(expiresAt)) {
			mapper.insertMissingScrapDeadlines(postingId, savers, title, expiresAt, ScheduleDtos.MAX_PER_USER, now);
		}
	}

	private static boolean isScheduleDate(LocalDate date) {
		return date != null && !date.isBefore(ScheduleDtos.DATE_MIN) && !date.isAfter(ScheduleDtos.DATE_MAX);
	}

	/** 자동 일정을 새로 만드는 마감일인지: 일정 날짜 범위 안이고 오늘(서울)이거나 그 뒤다. */
	private boolean isUpcoming(LocalDate date) {
		return isScheduleDate(date) && !date.isBefore(LocalDate.now(clock));
	}

	/** 스크랩을 풀 때 그 공고의 자동 마감 일정(source='SCRAP')만 지운다. 직접 만들거나 고친 일정은 남는다. */
	public void removeScrapDeadline(long userId, long postingId) {
		mapper.deleteScrapDeadline(userId, postingId);
	}

	/**
	 * 일정을 통째로 바꾼다(안 보낸 시각·메모·공고는 비운다). 남의 일정·없는 일정은 404 SCHEDULE_NOT_FOUND 다.
	 * 값 검사는 만들기와 같고 그것이 잠그기 전이다. 탈퇴 처리가 끝난 회원은 401 이다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public ScheduleItem update(long userId, long id, WriteRequest request) {
		Parsed parsed = parse(request);
		userLock.lock(userId);
		mapper.lockSchedule(id, userId).orElseThrow(ScheduleService::scheduleNotFound);
		requirePosting(parsed.postingId());
		try {
			mapper.updateSchedule(id, userId, parsed.postingId(), parsed.type(), parsed.title(), parsed.date(), parsed.time(),
					parsed.memo(), LocalDateTime.now(clock));
		} catch (DataIntegrityViolationException e) {
			throw postingGoneOrRethrow(parsed.postingId(), e);
		}
		return item(mapper.findOne(id, userId).orElseThrow());
	}

	/** 일정을 지운다. 남의 일정·없는 일정·이미 지운 일정은 404 SCHEDULE_NOT_FOUND 다(존재를 숨긴다). 탈퇴 처리가 끝난 회원은 401 이다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void delete(long userId, long id) {
		userLock.lock(userId);
		if (mapper.deleteSchedule(id, userId) == 0) {
			throw scheduleNotFound();
		}
	}

	private static ScheduleItem item(ScheduleRow r) {
		return new ScheduleItem(r.id(), r.type(), r.title(), r.scheduleDate(), r.scheduleTime() == null ? null : r.scheduleTime().format(TIME_TEXT),
				r.memo(), r.postingId(), r.postingTitle(), r.company(), r.livePostingId());
	}

	/** 검사를 마친 값. 제목·메모는 앞뒤 공백을 지우고(메모는 비면 null), 시각이 없으면 null 이다. */
	private record Parsed(String type, String title, LocalDate date, LocalTime time, String memo, Long postingId) {
	}

	/** 값 검사: 종류 → 날짜 → 시각 순서. DB 를 부르기 전에 끝난다. */
	private static Parsed parse(WriteRequest request) {
		String type = request.type();
		if (type == null || !ScheduleDtos.TYPES.contains(type)) {
			throw badRequest("INVALID_SCHEDULE_TYPE", "type 은 " + String.join("·", ScheduleDtos.TYPES) + " 중 하나로 주세요.");
		}
		LocalDate date = parseScheduleDate(request.scheduleDate());
		LocalTime time = parseScheduleTime(request.scheduleTime());
		return new Parsed(type, request.title().strip(), date, time, blankToNull(request.memo()), request.postingId());
	}

	/** 일정 날짜는 필수이고 yyyy-MM-dd 날짜만 받는다. 2000-01-01 ~ 2100-12-31 밖이면 거부한다. */
	private static LocalDate parseScheduleDate(String text) {
		if (text == null || text.isBlank()) {
			throw badRequest("INVALID_SCHEDULE_DATE", "일정 날짜를 yyyy-MM-dd 로 주세요.");
		}
		LocalDate date;
		try {
			date = LocalDate.parse(text.strip());
		} catch (DateTimeParseException e) {
			throw badRequest("INVALID_SCHEDULE_DATE", "일정 날짜는 yyyy-MM-dd 날짜로 주세요.");
		}
		if (date.isBefore(ScheduleDtos.DATE_MIN) || date.isAfter(ScheduleDtos.DATE_MAX)) {
			throw badRequest("INVALID_SCHEDULE_DATE", "일정 날짜는 2000-01-01부터 2100-12-31 사이로 주세요.");
		}
		return date;
	}

	/** 시각은 선택이다(없거나 비어 있으면 시각 미정). 있으면 HH:mm(00:00~23:59)만 받는다. */
	private static LocalTime parseScheduleTime(String text) {
		if (text == null || text.isBlank()) {
			return null;
		}
		String value = text.strip();
		if (!TIME.matcher(value).matches()) {
			throw badRequest("INVALID_SCHEDULE_TIME", "일정 시각은 HH:mm(00:00~23:59)으로 주세요.");
		}
		return LocalTime.parse(value);
	}

	private static LocalDate parseRangeDate(String text, String name) {
		if (text == null || text.isBlank()) {
			throw rangeError(name + " 를 yyyy-MM-dd 로 주세요.");
		}
		LocalDate date;
		try {
			date = LocalDate.parse(text.strip());
		} catch (DateTimeParseException e) {
			throw rangeError(name + " 는 yyyy-MM-dd 날짜로 주세요.");
		}
		if (date.isBefore(ScheduleDtos.DATE_MIN) || date.isAfter(ScheduleDtos.DATE_MAX)) {
			throw rangeError(name + " 는 2000-01-01부터 2100-12-31 사이로 주세요.");
		}
		return date;
	}

	/** 연결할 공고가 있으면 존재를 확인한다. 연결하지 않으면(null) 확인할 것이 없다. */
	private void requirePosting(Long postingId) {
		if (postingId != null && !mapper.postingExists(postingId)) {
			throw postingNotFound();
		}
	}

	/** 쓰는 순간 FK 오류가 났을 때: users 를 잠가 같은 사람의 충돌은 없으므로 남은 원인은 확인 직후 공고가 지워진 것뿐이다. */
	private RuntimeException postingGoneOrRethrow(Long postingId, DataIntegrityViolationException e) {
		if (postingId != null && !mapper.postingExists(postingId)) {
			return postingNotFound();
		}
		return e;
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.strip();
	}

	private static ApiException rangeError(String message) {
		return badRequest("INVALID_DATE_RANGE", message);
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

	private static ApiException postingNotFound() {
		return ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요.");
	}

	private static ApiException scheduleNotFound() {
		return ApiException.notFound("SCHEDULE_NOT_FOUND", "일정을 찾을 수 없어요.");
	}

}
