package com.ssafy.jobslab.domain.experience;

import java.net.URI;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.challenge.dto.ChallengeDtos.CheckinDeletionImpact;
import com.ssafy.jobslab.domain.challenge.mapper.ChallengeMapper;

@Service
public class ExperienceService {
    public record TagInput(@NotNull @Positive Long competencyId, @NotNull @Min(1) @Max(2) Integer level) {}
    public record Request(@NotNull LocalDate doneDate, @NotBlank String type,
            @NotBlank @Size(max = MAX_TASK, message = "한 일은 5,000자까지 적을 수 있어요.") String task,
            @Size(max = 2048) String outputLink, @NotNull List<@NotNull @Valid TagInput> competencies,
            @Size(max = 100) String title, LocalDate endDate, Boolean ongoing) {
        public Request(LocalDate doneDate, String type, String task, String outputLink, List<TagInput> competencies, String title) {
            this(doneDate, type, task, outputLink, competencies, title, null, null);
        }
        public Request(LocalDate doneDate, String type, String task, String outputLink, List<TagInput> competencies) {
            this(doneDate, type, task, outputLink, competencies, null, null, null);
        }
        boolean isOngoing() { return Boolean.TRUE.equals(ongoing); }
    }
    public record Tag(long competencyId, String name, int level) {}
    public record Checkin(long id, Long jobRoleId, String reason, Integer retryIntent, Integer immersion,
            String difficulty, LocalDate doneDate) {}
    /** doneDate 는 시작일이다(분석·체크아웃·챌린지가 이 날짜를 쓴다). endDate 가 null 이면 하루짜리이거나 ongoing(진행 중)이다. */
    public record Experience(long id, LocalDate doneDate, LocalDate endDate, boolean ongoing, String type, String task, String outputLink, String title,
            int revision, LocalDateTime createdAt, LocalDateTime updatedAt, List<Tag> competencies, List<Checkin> checkins) {}

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    /** 경험 날짜로 받는 가장 이른 날. 늦은 쪽 끝은 서울 기준 오늘이다(화면 utils/experiencePeriod.ts 와 같은 범위). */
    static final LocalDate MIN_DATE = LocalDate.of(2000, 1, 1);
    private static final Set<String> TYPES = Set.of("CLASS", "ASSIGNMENT", "PROJECT", "SELF",
            "INTERN", "ACTIVITY", "CONTEST", "CERT", "PARTTIME", "OTHER");
    static final int MAX_KEYWORD = 50;
    /** 한 일 글자 수. 화면(EXPERIENCE_TASK_MAX)과 같다. */
    static final int MAX_TASK = 5000;
    private static final String COLUMNS = "e.id, e.done_date, e.type, e.task, e.output_link, e.revision, e.created_at, e.updated_at, e.title, e.end_date, e.ongoing";
    private static final RowMapper<Experience> EXPERIENCE_ROW = (rs, n) -> new Experience(rs.getLong("id"),
            rs.getObject("done_date", LocalDate.class), rs.getObject("end_date", LocalDate.class), rs.getBoolean("ongoing"),
            rs.getString("type"), rs.getString("task"), rs.getString("output_link"), rs.getString("title"), rs.getInt("revision"),
            rs.getObject("created_at", LocalDateTime.class), rs.getObject("updated_at", LocalDateTime.class), List.of(), List.of());
    private final JdbcTemplate db;
    private final AnalysisInputLock inputLock;
    private final ChallengeMapper challengeMapper;
    public ExperienceService(JdbcTemplate db, AnalysisInputLock inputLock, ChallengeMapper challengeMapper) {
        this.db = db; this.inputLock = inputLock; this.challengeMapper = challengeMapper;
    }

    @Transactional
    public long create(long userId, Request request) {
        inputLock.lock(userId);
        validate(request);
        var key = new GeneratedKeyHolder();
        db.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(
                    "INSERT INTO experience (user_id, done_date, end_date, ongoing, type, task, output_link, title) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", new String[] { "id" });
            ps.setLong(1, userId); ps.setObject(2, request.doneDate()); ps.setObject(3, request.endDate());
            ps.setBoolean(4, request.isOngoing()); ps.setString(5, request.type());
            ps.setString(6, request.task()); ps.setString(7, request.outputLink());
            ps.setString(8, normalizeTitle(request.title())); return ps;
        }, key);
        long id = key.getKey().longValue();
        saveTags(id, request.competencies());
        markStale(userId, request.doneDate());
        return id;
    }

    @Transactional(readOnly = true)
    public Experience get(long userId, long id) {
        List<Experience> rows = db.query("SELECT " + COLUMNS + " FROM experience e WHERE e.id = ? AND e.user_id = ?", EXPERIENCE_ROW, id, userId);
        if (rows.isEmpty()) throw notFound();
        return withDetails(userId, rows).getFirst();
    }

    /** 태그와 체크아웃을 경험 id 묶음으로 한 번씩만 읽어 붙인다(건마다 읽으면 한 쪽 50건에 SQL 이 150번 더 나간다). */
    private List<Experience> withDetails(long userId, List<Experience> rows) {
        if (rows.isEmpty()) return List.of();
        List<Object> ids = new ArrayList<>(rows.stream().map(Experience::id).toList());
        String in = String.join(",", Collections.nCopies(ids.size(), "?"));
        Map<Long, List<Tag>> tags = new HashMap<>();
        db.query("SELECT ec.experience_id, c.id, c.display_name, ec.level FROM experience_competency ec JOIN competency c ON c.id = ec.competency_id WHERE ec.experience_id IN (" + in + ") ORDER BY ec.experience_id, c.id",
                (RowCallbackHandler) rs -> tags.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                        .add(new Tag(rs.getLong(2), rs.getString(3), rs.getInt(4))), ids.toArray());
        List<Object> args = new ArrayList<>(ids);
        args.add(userId);
        Map<Long, List<Checkin>> checkins = new HashMap<>();
        db.query("SELECT experience_id, id, job_role_id, reason, retry_intent, immersion, difficulty, done_date FROM checkin WHERE experience_id IN (" + in + ") AND user_id = ? ORDER BY experience_id, done_date, id",
                (RowCallbackHandler) rs -> checkins.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>())
                        .add(new Checkin(rs.getLong(2), rs.getObject(3, Long.class), rs.getString(4), rs.getObject(5, Integer.class),
                                rs.getObject(6, Integer.class), rs.getString(7), rs.getObject(8, LocalDate.class))), args.toArray());
        return rows.stream().map(e -> new Experience(e.id(), e.doneDate(), e.endDate(), e.ongoing(), e.type(), e.task(), e.outputLink(),
                e.title(), e.revision(), e.createdAt(), e.updatedAt(), tags.getOrDefault(e.id(), List.of()),
                checkins.getOrDefault(e.id(), List.of()))).toList();
    }

    /**
     * 내 경험 목록. null(검색어는 빈 글자 포함)인 조건은 빼고, 나머지는 모두 만족하는 기록만 준다.
     * keyword 는 제목·한 일·붙인 역량 이름에서 찾고, jobRoleId 는 그 직무에 이어진 역량(role_competency)이 하나라도 붙은 기록이다.
     */
    @Transactional(readOnly = true)
    public PageResponse<Experience> list(long userId, LocalDate from, LocalDate to, String type, Long competencyId, Long jobRoleId, String keyword, int page, int size, String sort) {
        if (page < 0 || size < 1 || size > 50 || (long) page * size > Integer.MAX_VALUE) throw bad("INVALID_PAGE", "페이지를 확인해 주세요.");
        if (from != null && to != null && from.isAfter(to)) throw bad("INVALID_PERIOD", "시작일이 종료일보다 늦어요.");
        if (type != null && !TYPES.contains(type)) throw bad("VALIDATION_FAILED", "경험 종류를 확인해 주세요.");
        if (competencyId != null && competencyId <= 0) throw bad("VALIDATION_FAILED", "역량을 확인해 주세요.");
        if (jobRoleId != null && jobRoleId <= 0) throw bad("VALIDATION_FAILED", "직무를 확인해 주세요.");
        String trimmed = keyword == null ? "" : keyword.strip();
        if (trimmed.length() > MAX_KEYWORD) throw bad("INVALID_KEYWORD", "검색어는 " + MAX_KEYWORD + "자 이하로 주세요.");
        if (!sort.equals("doneDate,desc") && !sort.equals("doneDate,asc")) throw bad("VALIDATION_FAILED", "정렬을 확인해 주세요.");
        StringBuilder where = new StringBuilder(" FROM experience e WHERE e.user_id = ?");
        List<Object> args = new ArrayList<>(); args.add(userId);
        if (from != null) { where.append(" AND e.done_date >= ?"); args.add(from); }
        if (to != null) { where.append(" AND e.done_date <= ?"); args.add(to); }
        if (type != null) { where.append(" AND e.type = ?"); args.add(type); }
        if (competencyId != null) { where.append(" AND EXISTS (SELECT 1 FROM experience_competency ec WHERE ec.experience_id = e.id AND ec.competency_id = ?)"); args.add(competencyId); }
        // 조인하면 역량 수만큼 같은 기록이 여러 줄이 되므로 EXISTS 로 있는지만 본다
        if (jobRoleId != null) { where.append(" AND EXISTS (SELECT 1 FROM experience_competency ec JOIN role_competency rc ON rc.competency_id = ec.competency_id WHERE ec.experience_id = e.id AND rc.job_role_id = ?)"); args.add(jobRoleId); }
        if (!trimmed.isEmpty()) {
            where.append(" AND (e.title LIKE CONCAT('%', ?, '%') ESCAPE '!' OR e.task LIKE CONCAT('%', ?, '%') ESCAPE '!'"
                    + " OR EXISTS (SELECT 1 FROM experience_competency ec JOIN competency c ON c.id = ec.competency_id WHERE ec.experience_id = e.id AND c.display_name LIKE CONCAT('%', ?, '%') ESCAPE '!'))");
            String like = escapeLike(trimmed);
            args.add(like); args.add(like); args.add(like);
        }
        long total = db.queryForObject("SELECT COUNT(*)" + where, Long.class, args.toArray());
        List<Object> paged = new ArrayList<>(args); paged.add(size); paged.add(page * size);
        String direction = sort.endsWith("asc") ? " ASC" : " DESC";
        List<Experience> rows = db.query("SELECT " + COLUMNS + where + " ORDER BY e.done_date" + direction + ", e.id" + direction + " LIMIT ? OFFSET ?", EXPERIENCE_ROW, paged.toArray());
        return new PageResponse<>(withDetails(userId, rows), page, size, total);
    }

    @Transactional
    public Experience update(long userId, long id, Request request) {
        inputLock.lock(userId);
        LocalDate oldDate = lockOwned(userId, id); validate(request);
        db.update("UPDATE experience SET done_date = ?, end_date = ?, ongoing = ?, type = ?, task = ?, output_link = ?, title = CASE WHEN ? IS NULL THEN title ELSE ? END, revision = revision + 1 WHERE id = ? AND user_id = ?",
                request.doneDate(), request.endDate(), request.isOngoing(), request.type(), request.task(), request.outputLink(), request.title(), normalizeTitle(request.title()), id, userId);
        db.update("DELETE FROM experience_competency WHERE experience_id = ?", id);
        saveTags(id, request.competencies());
        moveCheckins(userId, id, oldDate, request.doneDate());
        markStale(userId, oldDate);
        markStale(userId, request.doneDate());
        return get(userId, id);
    }

    /** 경험을 지울 때 함께 사라질 챌린지 인증 수와, 그 인증이 걸린 챌린지 수(중복 없음). */
    public record DeletionImpact(int challengeCertificationCount, int challengeCount) {}

    /**
     * 경험을 지우면 그 경험의 체크아웃이 지워져, 체크아웃으로 한 챌린지 인증이 달성도에서 빠진다(인증 행은 남지만 읽을 때 다시 확인한다).
     * 그래서 지금 달성도에 실제로 세어지는 인증만 센다: 참여 중(JOINED)이고 지워지지 않은 챌린지의 유효 인증.
     * 유효 여부는 달성도와 같은 조건(ChallengeMapper.validCertification)을 그대로 쓴다. 인증 날짜 기준이 바뀌어도(QA D-6) 따로 고칠 곳이 없다.
     * 실험 인증은 경험을 지워도 그대로라 세지 않는다.
     */
    @Transactional(readOnly = true)
    public DeletionImpact deletionImpact(long userId, long id) {
        Integer owned = db.queryForObject("SELECT COUNT(*) FROM experience WHERE id = ? AND user_id = ?", Integer.class, id, userId);
        if (owned == null || owned == 0) throw notFound();
        CheckinDeletionImpact impact = challengeMapper.countCheckinDeletionImpact(userId, id, null, LocalDate.now(SEOUL));
        return new DeletionImpact(impact.certificationCount(), impact.challengeCount());
    }

    @Transactional
    public void delete(long userId, long id) {
        inputLock.lock(userId);
        LocalDate doneDate = lockOwned(userId, id);
        db.update("DELETE FROM evidence_link WHERE experience_id = ?", id);
        db.update("DELETE FROM peer_feedback WHERE experience_id = ?", id);
        db.update("DELETE FROM team_share WHERE experience_id = ?", id);
        db.update("DELETE FROM checkin WHERE experience_id = ? AND user_id = ?", id, userId);
        // B1 역량 추천: 추천 행(추천이 작업을 FK 로 가리킨다)과 작업의 결과·호출 기록은 지운다(경험 글에서 나온 이유가 들어 있다).
        // ai_job 행은 지우지 않고 experience_id 만 비운다. 지우면 "만들고 → 추천 요청 → 경험 삭제"를 되풀이해 하루 한도(countJobsSince)를 피할 수 있다.
        db.update("DELETE FROM skill_tag_suggestion WHERE experience_id = ?", id);
        db.update("DELETE FROM ai_result WHERE ai_job_id IN (SELECT id FROM ai_job WHERE feature = 'SKILL_TAG' AND experience_id = ?)", id);
        db.update("DELETE FROM ai_call_log WHERE ai_job_id IN (SELECT id FROM ai_job WHERE feature = 'SKILL_TAG' AND experience_id = ?)", id);
        // updated_at = updated_at 는 일부러 쓴다. 끝난 작업의 updated_at 이 응답의 finishedAt(완료 시각)이라, ON UPDATE 로 바뀌지 않게 막는다.
        db.update("UPDATE ai_job SET experience_id = NULL, updated_at = updated_at WHERE feature = 'SKILL_TAG' AND experience_id = ?", id);
        db.update("DELETE FROM experience_competency WHERE experience_id = ?", id);
        db.update("DELETE FROM experience WHERE id = ? AND user_id = ?", id, userId);
        markStale(userId, doneDate);
    }

    /** 경험을 잠그고 그 날짜를 돌려준다. 없거나 남의 것이면 404. */
    private LocalDate lockOwned(long userId, long id) {
        List<LocalDate> rows = db.query("SELECT done_date FROM experience WHERE id = ? AND user_id = ? FOR UPDATE",
                (rs, n) -> rs.getObject(1, LocalDate.class), id, userId);
        if (rows.isEmpty()) throw notFound();
        return rows.getFirst();
    }
    /**
     * 경험과 함께 남긴 체크아웃은 날짜가 경험 날짜와 같다. 경험 날짜를 고치면 같이 옮겨 선호 점수의 날짜가 어긋나지 않게 한다.
     * 나중에 따로 추가한 체크아웃은 남긴 날짜를 가지므로(옛 경험 날짜와 다르면) 그대로 둔다.
     */
    private void moveCheckins(long userId, long id, LocalDate oldDate, LocalDate newDate) {
        if (oldDate.equals(newDate)) return;
        db.update("UPDATE checkin SET done_date = ? WHERE experience_id = ? AND user_id = ? AND done_date = ?", newDate, id, userId, oldDate);
    }
    /** 경험이 바뀌면 그 날짜를 포함하는 CURRENT 분석을 STALE 로 표시한다 (CheckinService.markStale 과 같다). */
    private void markStale(long userId, LocalDate date) {
        db.update("UPDATE analysis_snapshot SET status='STALE' WHERE user_id=? AND status='CURRENT' AND ? BETWEEN period_start AND period_end", userId, date);
    }
    private static String normalizeTitle(String title) {
        return title == null || title.isBlank() ? null : title.strip();
    }
    private void saveTags(long id, List<TagInput> tags) {
        for (TagInput tag : tags) db.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, ?, ?)", id, tag.competencyId(), tag.level());
    }
    private void validate(Request request) {
        if (!TYPES.contains(request.type())) throw bad("VALIDATION_FAILED", "경험 종류를 확인해 주세요.");
        if (request.endDate() != null && request.isOngoing()) throw bad("VALIDATION_FAILED", "진행 중인 경험에는 종료일을 넣을 수 없어요.");
        if (request.endDate() != null && request.endDate().isBefore(request.doneDate())) throw bad("INVALID_PERIOD", "종료일이 시작일보다 빠를 수 없어요.");
        LocalDate today = LocalDate.now(SEOUL);
        if (request.doneDate().isBefore(MIN_DATE) || (request.endDate() != null && request.endDate().isBefore(MIN_DATE)))
            throw bad("INVALID_PERIOD", "경험 날짜는 2000년 1월 1일부터 넣을 수 있어요.");
        if (request.doneDate().isAfter(today) || (request.endDate() != null && request.endDate().isAfter(today)))
            throw bad("INVALID_PERIOD", "경험 날짜는 오늘 이후로 넣을 수 없어요.");
        if (request.outputLink() != null && !request.outputLink().isBlank()) {
            try {
                URI uri = URI.create(request.outputLink());
                if (!("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) || uri.getHost() == null) throw new IllegalArgumentException();
            } catch (IllegalArgumentException e) { throw bad("VALIDATION_FAILED", "결과물 링크는 http 또는 https 주소여야 해요."); }
        }
        Set<Long> ids = new HashSet<>();
        for (TagInput tag : request.competencies()) {
            if (!ids.add(tag.competencyId())) throw bad("VALIDATION_FAILED", "같은 역량을 두 번 넣을 수 없어요.");
            Integer count = db.queryForObject("SELECT COUNT(*) FROM competency WHERE id = ?", Integer.class, tag.competencyId());
            if (count == null || count == 0) throw bad("VALIDATION_FAILED", "존재하지 않는 역량이에요.");
        }
    }
    /** LIKE 패턴 문자(%, _)와 이스케이프 문자(!)를 글자 그대로 찾게 한다. 쿼리는 ESCAPE '!' 를 쓴다(회원·공고 검색과 같은 방식). */
    private static String escapeLike(String value) {
        return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
    }
    private static ApiException bad(String code, String message) { return new ApiException(HttpStatus.BAD_REQUEST, code, message); }
    private static ApiException notFound() { return ApiException.notFound("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요."); }
}
