package com.ssafy.jobslab.domain.checkin;

import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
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
public class CheckinService {
    public record Request(@NotNull @Positive Long experienceId, @Positive Long jobRoleId,
            @NotBlank String reason, @Min(1) @Max(5) Integer retryIntent,
            @Min(1) @Max(5) Integer immersion, @Size(max = 255) String difficulty, @NotNull LocalDate doneDate) {}
    public record Checkin(long id, long experienceId, Long jobRoleId, String reason,
            Integer retryIntent, Integer immersion, String difficulty, LocalDate doneDate,
            LocalDate createdDate) {}

    /** 목록 정렬 기준. DONE_DATE(기본)는 체크아웃 날짜(경험 기록의 날짜), CREATED_AT 은 체크아웃을 남긴 시각. 홈 주간 막대·챌린지 인증이 쓴다. */
    private static final String SORT_DONE_DATE = "doneDate";
    private static final String SORT_CREATED_AT = "createdAt";
    private static final Set<String> REASONS = Set.of("VOLUNTEER", "ASSIGNED", "REQUIRED", "OTHER");
    private static final String COLUMNS = "id,experience_id,job_role_id,reason,retry_intent,immersion,difficulty,done_date,created_at";
    private static final RowMapper<Checkin> CHECKIN_ROW = (rs, n) -> new Checkin(rs.getLong(1), rs.getLong(2), rs.getObject(3, Long.class),
            rs.getString(4), rs.getObject(5, Integer.class), rs.getObject(6, Integer.class), rs.getString(7),
            rs.getObject(8, LocalDate.class), createdDate(rs.getObject(9, LocalDateTime.class)));
    private final JdbcTemplate db;
    private final AnalysisInputLock inputLock;
    private final ChallengeMapper challengeMapper;
    public CheckinService(JdbcTemplate db, AnalysisInputLock inputLock, ChallengeMapper challengeMapper) {
        this.db = db; this.inputLock = inputLock; this.challengeMapper = challengeMapper;
    }

    @Transactional
    public Checkin create(long userId, Request request) {
        inputLock.lock(userId);
        validateAndLockExperience(userId, request);
        LocalDate date = request.doneDate();
        var key = new GeneratedKeyHolder();
        db.update(c -> {
            PreparedStatement ps = c.prepareStatement("INSERT INTO checkin (user_id,experience_id,job_role_id,reason,retry_intent,immersion,difficulty,done_date) VALUES (?,?,?,?,?,?,?,?)", new String[]{"id"});
            ps.setLong(1,userId); ps.setLong(2,request.experienceId()); ps.setObject(3,request.jobRoleId());
            ps.setString(4,request.reason()); ps.setObject(5,request.retryIntent()); ps.setObject(6,request.immersion());
            ps.setString(7,request.difficulty()); ps.setObject(8,date); return ps;
        }, key);
        markStale(userId, date);
        return get(userId, key.getKey().longValue());
    }

    @Transactional(readOnly = true)
    public Checkin get(long userId, long id) {
        return db.query("SELECT " + COLUMNS + " FROM checkin WHERE user_id=? AND id=?", CHECKIN_ROW, userId, id)
                .stream().findFirst().orElseThrow(CheckinService::notFound);
    }

    @Transactional(readOnly = true)
    public PageResponse<Checkin> list(long userId, Long experienceId, Long jobRoleId, int page, int size, String sort) {
        if (sort != null && !SORT_DONE_DATE.equals(sort) && !SORT_CREATED_AT.equals(sort)) throw bad();
        if (page < 0 || size < 1 || size > 50 || (long)page * size > Integer.MAX_VALUE || (experienceId != null && experienceId <= 0) || (jobRoleId != null && jobRoleId <= 0)) throw bad();
        if (experienceId != null && db.queryForList("SELECT id FROM experience WHERE id=? AND user_id=?", Long.class, experienceId,userId).isEmpty()) throw experienceNotFound();
        String filter = "user_id=?" + (experienceId == null ? "" : " AND experience_id=?") + (jobRoleId == null ? "" : " AND job_role_id=?");
        var args = new java.util.ArrayList<Object>(); args.add(userId);
        if (experienceId != null) args.add(experienceId);
        if (jobRoleId != null) args.add(jobRoleId);
        long total = db.queryForObject("SELECT COUNT(*) FROM checkin WHERE " + filter, Long.class, args.toArray());
        args.add(size); args.add(page * size);
        List<Checkin> rows = db.query("SELECT " + COLUMNS + " FROM checkin WHERE " + filter + " ORDER BY " + (SORT_CREATED_AT.equals(sort) ? "created_at" : "done_date") + " DESC,id DESC LIMIT ? OFFSET ?", CHECKIN_ROW, args.toArray());
        return new PageResponse<>(rows,page,size,total);
    }

    @Transactional
    public Checkin update(long userId, long id, Request request) {
        inputLock.lock(userId);
        Checkin old = lock(userId,id);
        if (!request.experienceId().equals(old.experienceId())) throw bad();
        validateAndLockExperience(userId,request);
        LocalDate date = request.doneDate();
        db.update("UPDATE checkin SET job_role_id=?,reason=?,retry_intent=?,immersion=?,difficulty=?,done_date=? WHERE id=? AND user_id=?",
                request.jobRoleId(),request.reason(),request.retryIntent(),request.immersion(),request.difficulty(),date,id,userId);
        markStale(userId,old.doneDate()); markStale(userId,date);
        return get(userId,id);
    }

    /** 체크아웃 하나를 지울 때 함께 사라질 챌린지 인증 수와 챌린지 수. 달성도와 같은 조건으로 센다(ExperienceService.deletionImpact 와 같은 쿼리). */
    public record DeletionImpact(int challengeCertificationCount, int challengeCount) {}

    @Transactional(readOnly = true)
    public DeletionImpact deletionImpact(long userId, long id) {
        get(userId, id);
        CheckinDeletionImpact impact = challengeMapper.countCheckinDeletionImpact(userId, null, id, LocalDate.now(ZoneId.of("Asia/Seoul")));
        return new DeletionImpact(impact.certificationCount(), impact.challengeCount());
    }

    @Transactional
    public void delete(long userId, long id) {
        inputLock.lock(userId);
        Checkin old = lock(userId,id);
        db.update("DELETE FROM checkin WHERE id=? AND user_id=?",id,userId);
        markStale(userId,old.doneDate());
    }

    private Checkin lock(long userId,long id) {
        if (db.queryForList("SELECT id FROM checkin WHERE id=? AND user_id=? FOR UPDATE",Long.class,id,userId).isEmpty()) throw notFound();
        return get(userId,id);
    }
    private void validateAndLockExperience(long userId, Request r) {
        if (!REASONS.contains(r.reason())) throw bad();
        if (r.jobRoleId() != null && db.queryForList("SELECT id FROM job_role WHERE id=?",Long.class,r.jobRoleId()).isEmpty()) throw bad();
        if (db.queryForList("SELECT id FROM experience WHERE id=? AND user_id=? FOR UPDATE",Long.class,r.experienceId(),userId).isEmpty()) throw experienceNotFound();
    }
    private void markStale(long userId,LocalDate date) {
        db.update("UPDATE analysis_snapshot SET status='STALE' WHERE user_id=? AND status='CURRENT' AND ? BETWEEN period_start AND period_end",userId,date);
    }
    /**
     * 체크아웃을 남긴 날(작성일). created_at 은 DB 기본값(CURRENT_TIMESTAMP)이라 DB 시간대의 벽시계 시각이다.
     * 운영 MySQL 은 TZ=Asia/Seoul, 테스트 H2 는 JVM 시간대(build.gradle 에서 Asia/Seoul 고정)라 그 날짜가 곧 한국 날짜다.
     * 하루 한도(AiJobService)·챌린지(CAST(r.created_at AS DATE))가 created_at 을 읽는 방식과 같은 기준이다.
     */
    private static LocalDate createdDate(LocalDateTime createdAt) { return createdAt == null ? null : createdAt.toLocalDate(); }
    private static ApiException bad() { return new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","입력값을 확인해 주세요."); }
    private static ApiException notFound() { return ApiException.notFound("CHECKIN_NOT_FOUND","체크아웃을 찾을 수 없어요."); }
    private static ApiException experienceNotFound() { return ApiException.notFound("EXPERIENCE_NOT_FOUND","경험 기록을 찾을 수 없어요."); }
}
