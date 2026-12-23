package com.ssafy.jobslab.domain.posting;

import java.net.URI;
import java.sql.PreparedStatement;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.schedule.service.ScheduleService;

@RestController
@RequestMapping("/api/scraps")
public class ScrapController {
    /** reason·note 는 안 보내도 된다(12/22 하트 저장). 안 보낸 reason 은 빈 글자로 저장한다. */
    public record Create(@NotNull @Positive Long postingId, @Size(max=50) String reason, @Size(max=500) String note) {}
    public record Edit(@NotBlank @Size(max=50) String reason, @Size(max=500) String note) {}
    /** expired: 저장 때 복사한 마감일(expiresAt)이 서울 기준 오늘보다 이전이면 true, 마감일이 없으면 false. 홈 savedPostings 와 같은 규칙. */
    public record Scrap(long id, long postingId, String title, String company, LocalDate expiresAt, boolean expired,
                        String reason, String note, LocalDateTime savedAt,
                        boolean scheduleAdded) {}
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    private final JdbcTemplate db;
    private final CurrentUser currentUser;
    private final AnalysisInputLock inputLock;
    private final ScheduleService scheduleService;
    private final Clock clock;
    @Autowired
    public ScrapController(JdbcTemplate db, CurrentUser currentUser, AnalysisInputLock inputLock, ScheduleService scheduleService) { this(db, currentUser, inputLock, scheduleService, Clock.system(SEOUL)); }
    /** 테스트에서 오늘 날짜를 고정하려고 Clock 을 받는다. */
    ScrapController(JdbcTemplate db, CurrentUser currentUser, AnalysisInputLock inputLock, ScheduleService scheduleService, Clock clock) { this.db = db; this.currentUser = currentUser; this.inputLock = inputLock; this.scheduleService = scheduleService; this.clock = clock; }

    // 마감일은 저장할 때의 복사본(expires_at_snapshot)이 아니라 공고의 지금 값이다. 공고가 고쳐져도 상세·지원 현황·내 일정과 같다.
    private static final String SELECT = "SELECT s.id, s.posting_id, s.title_snapshot, s.company_snapshot, p.expires_at, s.reason, s.note, s.saved_at "
            + "FROM scrap s JOIN job_posting p ON p.id = s.posting_id WHERE s.user_id = ?";
    private List<Scrap> query(String sql, Object... args) {
        LocalDate today = LocalDate.now(clock);
        return db.query(sql, (rs, n) -> {
            LocalDate expiresAt = rs.getObject(5, LocalDate.class);
            return new Scrap(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getString(4), expiresAt,
                    expiresAt != null && expiresAt.isBefore(today), rs.getString(6), rs.getString(7), rs.getObject(8, LocalDateTime.class), false);
        }, args);
    }
    private Scrap get(long user, long id) {
        return query(SELECT + " AND s.id = ?", user, id).stream().findFirst().orElseThrow(() -> ApiException.notFound("SCRAP_NOT_FOUND", "관심 공고를 찾을 수 없어요."));
    }
    @GetMapping
    public PageResponse<Scrap> list(Authentication auth, @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="20") int size) {
        long user = currentUser.requireId(auth);
        if (page < 0 || size < 1 || size > 50 || (long) page * size > Integer.MAX_VALUE) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "페이지를 확인해 주세요.");
        long total = db.queryForObject("SELECT COUNT(*) FROM scrap WHERE user_id = ?", Long.class, user);
        return new PageResponse<>(query(SELECT + " ORDER BY s.saved_at DESC, s.id DESC LIMIT ? OFFSET ?", user, size, page * size), page, size, total);
    }
    @PostMapping
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<Scrap> create(Authentication auth, @Valid @RequestBody Create request) {
        long user = currentUser.requireId(auth);
        inputLock.lock(user);
        var key = new GeneratedKeyHolder();
        int inserted;
        try {
            inserted = db.update(connection -> {
                PreparedStatement ps = connection.prepareStatement("INSERT INTO scrap (user_id, posting_id, title_snapshot, company_snapshot, expires_at_snapshot, reason, note) SELECT ?, id, title, company, expires_at, ?, ? FROM job_posting WHERE id = ?", new String[]{"id"});
                ps.setLong(1, user); ps.setString(2, request.reason() == null ? "" : request.reason().trim()); ps.setString(3, request.note() == null ? null : request.note().trim()); ps.setLong(4, request.postingId()); return ps;
            }, key);
        } catch (DuplicateKeyException e) { throw new ApiException(HttpStatus.CONFLICT, "SCRAP_ALREADY_EXISTS", "이미 저장한 공고예요."); }
        if (inserted == 0) throw ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요.");
        long id = key.getKey().longValue();
        boolean scheduleAdded = addDeadlineSchedule(user, request.postingId());
        Scrap saved = get(user, id);
        return ResponseEntity.created(URI.create("/api/scraps/" + id)).body(new Scrap(saved.id(), saved.postingId(), saved.title(), saved.company(),
                saved.expiresAt(), saved.expired(), saved.reason(), saved.note(), saved.savedAt(), scheduleAdded));
    }
    @PatchMapping("/{id}")
    @Transactional
    public Scrap update(Authentication auth, @PathVariable long id, @Valid @RequestBody Edit request) {
        long user = currentUser.requireId(auth);
        inputLock.lock(user);
        if (db.update("UPDATE scrap SET reason = ?, note = ? WHERE id = ? AND user_id = ?", request.reason().trim(), request.note() == null ? null : request.note().trim(), id, user) == 0) get(user, id);
        return get(user, id);
    }
    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
        long user = currentUser.requireId(auth);
        inputLock.lock(user);
        var postingIds = db.queryForList("SELECT posting_id FROM scrap WHERE id = ? AND user_id = ?", Long.class, id, user);
        if (db.update("DELETE FROM scrap WHERE id = ? AND user_id = ?", id, user) == 0) throw ApiException.notFound("SCRAP_NOT_FOUND", "관심 공고를 찾을 수 없어요.");
        // 스크랩이 만든 마감 일정만 지운다(직접 만든 일정은 남는다).
        postingIds.forEach(postingId -> scheduleService.removeScrapDeadline(user, postingId));
        return ResponseEntity.noContent().build();
    }

    /** 저장한 공고의 마감일을 내 일정에 넣는다(스크랩과 같은 트랜잭션). 일정 규칙은 ScheduleService 가 맡는다. */
    private boolean addDeadlineSchedule(long user, long postingId) {
        var rows = db.query("SELECT company, title, expires_at FROM job_posting WHERE id = ?",
                (rs, n) -> new Object[]{rs.getString(1), rs.getString(2), rs.getObject(3, LocalDate.class)}, postingId);
        if (rows.isEmpty()) return false;
        return scheduleService.addScrapDeadline(user, postingId, (String) rows.get(0)[0], (String) rows.get(0)[1], (LocalDate) rows.get(0)[2]);
    }
}
