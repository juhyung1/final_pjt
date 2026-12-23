package com.ssafy.jobslab.domain.posting.service;

import java.sql.PreparedStatement;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.posting.dto.LivePostingDetail;
import com.ssafy.jobslab.domain.posting.dto.SavedScrap;
import com.ssafy.jobslab.domain.schedule.service.LiveScrapDeadlineService;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;

/**
 * 실시간 공공기관 공고의 관심 저장(live_scrap)과, 등록 공고 관심 저장(scrap)까지 합친 목록.
 * <p>
 * 실시간 공고는 job_posting 에 없고 마감되면 공공데이터 목록에서 빠진다. 그래서 저장할 때 상세까지 snapshot(JSON)에 복사한다.
 * 복사하는 값은 화면이 보낸 것이 아니라 서버가 받아 둔 목록의 것이다. scrap 표와 /api/scraps 는 바꾸지 않는다.
 */
@Service
public class LiveScrapService {

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final String SELECT = "SELECT id, live_posting_id, title, company, expires_at, reason, note, saved_at FROM live_scrap WHERE user_id = ?";

	// 등록 공고의 마감일은 공고의 지금 값을 읽는다(저장할 때의 복사본은 공고가 고쳐지면 어긋난다).
	// 저장한 때가 최신인 것부터. 같은 초에 저장했으면 실시간 공고를 먼저, 같은 표 안에서는 id 가 큰 것부터다.
	private static final String MERGED = """
			SELECT id, posting_id, live_posting_id, title, company, expires_at, reason, note, saved_at FROM (
				SELECT s.id, s.posting_id, NULL AS live_posting_id, s.title_snapshot AS title, s.company_snapshot AS company,
					p.expires_at AS expires_at, s.reason, s.note, s.saved_at
				FROM scrap s JOIN job_posting p ON p.id = s.posting_id WHERE s.user_id = ?
				UNION ALL
				SELECT id, NULL, live_posting_id, title, company, expires_at, reason, note, saved_at FROM live_scrap WHERE user_id = ?
			) saved
			ORDER BY saved_at DESC, CASE WHEN live_posting_id IS NULL THEN 1 ELSE 0 END, id DESC
			LIMIT ? OFFSET ?
			""";

	private final JdbcTemplate db;
	private final LivePostingService live;
	private final AnalysisInputLock inputLock;
	private final LiveScrapDeadlineService deadlines;
	private final ObjectMapper json;
	private final Clock clock;

	@Autowired
	public LiveScrapService(JdbcTemplate db, LivePostingService live, AnalysisInputLock inputLock,
			LiveScrapDeadlineService deadlines, ObjectMapper json) {
		this(db, live, inputLock, deadlines, json, Clock.system(SEOUL));
	}

	/** 테스트에서 오늘 날짜를 고정하려고 Clock 을 받는다. */
	LiveScrapService(JdbcTemplate db, LivePostingService live, AnalysisInputLock inputLock,
			LiveScrapDeadlineService deadlines, ObjectMapper json, Clock clock) {
		this.db = db;
		this.live = live;
		this.inputLock = inputLock;
		this.deadlines = deadlines;
		this.json = json;
		this.clock = clock;
	}

	/** 등록 공고와 실시간 공고를 합친 관심 공고 한 쪽. */
	public PageResponse<SavedScrap> list(long userId, int page, int size) {
		long total = count("SELECT COUNT(*) FROM scrap WHERE user_id = ?", userId)
				+ count("SELECT COUNT(*) FROM live_scrap WHERE user_id = ?", userId);
		LocalDate today = LocalDate.now(clock);
		List<SavedScrap> content = db.query(MERGED, (rs, n) -> {
			LocalDate expiresAt = rs.getObject(6, LocalDate.class);
			return new SavedScrap(rs.getLong(1), rs.getObject(2, Long.class), rs.getObject(3, Long.class), rs.getString(4),
					rs.getString(5), expiresAt, expired(expiresAt, today), rs.getString(7), rs.getString(8),
					rs.getObject(9, LocalDateTime.class), false);
		}, userId, userId, size, (long) page * size);
		return new PageResponse<>(content, page, size, total);
	}

	/** 저장해 둔 실시간 공고 번호 → live_scrap id. 목록에 관심 표시(하트)를 붙이고 바로 취소할 수 있게 한다. */
	public Map<Long, Long> savedScrapIds(long userId) {
		Map<Long, Long> saved = new HashMap<>();
		db.query("SELECT live_posting_id, id FROM live_scrap WHERE user_id = ?",
				(RowCallbackHandler) rs -> saved.put(rs.getLong(1), rs.getLong(2)), userId);
		return saved;
	}

	/**
	 * 상세 한 건. 지금 목록에 있으면 그 내용, 없거나 받아 올 수 없으면 내가 저장해 둔 사본(관심 저장 또는 지원 상태)을 준다.
	 * 둘 다 없으면 404 LIVE_POSTING_NOT_FOUND (한 번도 받지 못했으면 503).
	 *
	 * @param userId 비로그인이면 null
	 */
	public LivePostingDetail detail(Long userId, long livePostingId) {
		Copy copy = userId == null ? null : findCopy(userId, livePostingId);
		LivePostingService.Lookup lookup;
		try {
			lookup = live.lookup(livePostingId);
		} catch (ApiException e) {
			if (copy == null) {
				throw e;
			}
			return toDetail(copy.posting(), copy.scrapId(), true, copy.savedAt(), false);
		}
		if (lookup.posting() != null) {
			return toDetail(lookup.posting(), copy == null ? null : copy.scrapId(), false, lookup.fetchedAt(), lookup.stale());
		}
		if (copy != null) {
			return toDetail(copy.posting(), copy.scrapId(), true, copy.savedAt(), false);
		}
		throw postingNotFound();
	}

	/** 저장할 공고를 받아 둔 목록에서 찾는다. 외부 호출이 걸릴 수 있어 {@link #create} 의 트랜잭션 밖에서 먼저 부른다. */
	public PublicRecruitment requireListed(long livePostingId) {
		PublicRecruitment posting = live.lookup(livePostingId).posting();
		if (posting == null) {
			throw postingNotFound();
		}
		return posting;
	}

	/** 저장하고 마감일을 내 일정에 넣는다. 같은 공고를 두 번 저장하면 409. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public SavedScrap create(long userId, PublicRecruitment posting, String reason, String note) {
		inputLock.lock(userId);
		String title = clip(posting.title());
		String company = clip(posting.institution());
		String snapshot = json.writeValueAsString(posting);
		var key = new GeneratedKeyHolder();
		try {
			db.update(connection -> {
				PreparedStatement ps = connection.prepareStatement(
						"INSERT INTO live_scrap (user_id, live_posting_id, title, company, expires_at, snapshot, reason, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
						new String[] { "id" });
				ps.setLong(1, userId);
				ps.setLong(2, posting.id());
				ps.setString(3, title);
				ps.setString(4, company);
				ps.setObject(5, posting.endDate());
				ps.setString(6, snapshot);
				ps.setString(7, reason == null ? "" : reason.trim());
				ps.setString(8, note == null ? null : note.trim());
				return ps;
			}, key);
		} catch (DuplicateKeyException e) {
			throw new ApiException(HttpStatus.CONFLICT, "SCRAP_ALREADY_EXISTS", "이미 저장한 공고예요.");
		}
		boolean scheduleAdded = deadlines.add(userId, posting.id(), company, title, posting.endDate());
		SavedScrap saved = get(userId, key.getKey().longValue());
		return new SavedScrap(saved.id(), null, saved.livePostingId(), saved.title(), saved.company(), saved.expiresAt(),
				saved.expired(), saved.reason(), saved.note(), saved.savedAt(), scheduleAdded);
	}

	@Transactional
	public SavedScrap update(long userId, long id, String reason, String note) {
		inputLock.lock(userId);
		db.update("UPDATE live_scrap SET reason = ?, note = ? WHERE id = ? AND user_id = ?", reason.trim(),
				note == null ? null : note.trim(), id, userId);
		return get(userId, id);
	}

	/** 저장을 풀고 자동으로 만든 마감 일정만 지운다. 남의 것·없는 것은 404. */
	@Transactional
	public void delete(long userId, long id) {
		inputLock.lock(userId);
		SavedScrap saved = get(userId, id);
		db.update("DELETE FROM live_scrap WHERE id = ? AND user_id = ?", id, userId);
		deadlines.remove(userId, saved.livePostingId());
	}

	private SavedScrap get(long userId, long id) {
		LocalDate today = LocalDate.now(clock);
		return db.query(SELECT + " AND id = ?", (rs, n) -> {
			LocalDate expiresAt = rs.getObject(5, LocalDate.class);
			return new SavedScrap(rs.getLong(1), null, rs.getLong(2), rs.getString(3), rs.getString(4), expiresAt,
					expired(expiresAt, today), rs.getString(6), rs.getString(7), rs.getObject(8, LocalDateTime.class), false);
		}, userId, id).stream().findFirst()
				.orElseThrow(() -> ApiException.notFound("SCRAP_NOT_FOUND", "관심 공고를 찾을 수 없어요."));
	}

	/** 관심 저장 사본. 관심 저장이 없으면 지원 상태를 남길 때 저장한 사본(scrapId 없음)을 쓴다. */
	private Copy findCopy(long userId, long livePostingId) {
		return queryCopy("SELECT id, snapshot, saved_at FROM live_scrap WHERE user_id = ? AND live_posting_id = ?", userId,
				livePostingId).or(() -> queryCopy(
						"SELECT NULL, snapshot, created_at FROM live_application WHERE user_id = ? AND live_posting_id = ?",
						userId, livePostingId))
				.orElse(null);
	}

	private Optional<Copy> queryCopy(String sql, long userId, long livePostingId) {
		return db.query(sql,
				(rs, n) -> new Copy(rs.getObject(1, Long.class), json.readValue(rs.getString(2), PublicRecruitment.class),
						rs.getObject(3, LocalDateTime.class)),
				userId, livePostingId).stream().findFirst();
	}

	private long count(String sql, long userId) {
		return db.queryForObject(sql, Long.class, userId);
	}

	private static LivePostingDetail toDetail(PublicRecruitment p, Long scrapId, boolean fromSavedCopy,
			LocalDateTime fetchedAt, boolean stale) {
		PublicRecruitment.Detail d = p.detail() == null ? PublicRecruitment.Detail.EMPTY : p.detail();
		String education = String.join(", ", LivePostingService.splitList(d.education()));
		return new LivePostingDetail(p.id(), p.title(), p.institution(), LivePostingService.splitList(p.hireTypes()),
				p.recruitType(), LivePostingService.splitList(p.regions()), p.startDate(), p.endDate(), p.sourceUrl(),
				d.qualification(), d.preference(), d.preferenceCondition(), d.process(), d.disqualification(),
				education.isEmpty() ? null : education, d.headcount(), LivePostingService.splitList(d.ncsNames()),
				d.substitute(), scrapId != null, scrapId, fromSavedCopy, fetchedAt, stale);
	}

	private static boolean expired(LocalDate expiresAt, LocalDate today) {
		return expiresAt != null && expiresAt.isBefore(today);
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

	private record Copy(Long scrapId, PublicRecruitment posting, LocalDateTime savedAt) {
	}

}
