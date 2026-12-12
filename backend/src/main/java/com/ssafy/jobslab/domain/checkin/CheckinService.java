package com.ssafy.jobslab.domain.checkin;

import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import jakarta.validation.constraints.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;

@Service
public class CheckinService {
    public record Request(@NotNull @Positive Long experienceId, @Positive Long jobRoleId,
            @NotBlank String reason, @Min(1) @Max(5) Integer retryIntent,
            @Min(1) @Max(5) Integer immersion, @Size(max = 255) String difficulty, @NotNull LocalDate doneDate) {}
    public record Checkin(long id, long experienceId, Long jobRoleId, String reason,
            Integer retryIntent, Integer immersion, String difficulty, LocalDate doneDate) {}

    private static final Set<String> REASONS = Set.of("VOLUNTEER", "ASSIGNED", "REQUIRED", "OTHER");
    private final JdbcTemplate db;
    private final AnalysisInputLock inputLock;
    public CheckinService(JdbcTemplate db, AnalysisInputLock inputLock) { this.db = db; this.inputLock = inputLock; }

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
        return db.query("SELECT id,experience_id,job_role_id,reason,retry_intent,immersion,difficulty,done_date FROM checkin WHERE user_id=? AND id=?",
                (rs,n) -> new Checkin(rs.getLong(1),rs.getLong(2),rs.getObject(3,Long.class),rs.getString(4),rs.getObject(5,Integer.class),rs.getObject(6,Integer.class),rs.getString(7),rs.getObject(8,LocalDate.class)), userId,id)
                .stream().findFirst().orElseThrow(CheckinService::notFound);
    }

    @Transactional(readOnly = true)
    public PageResponse<Checkin> list(long userId, Long experienceId, Long jobRoleId, int page, int size) {
        if (page < 0 || size < 1 || size > 50 || (long)page * size > Integer.MAX_VALUE || (experienceId != null && experienceId <= 0) || (jobRoleId != null && jobRoleId <= 0)) throw bad();
        if (experienceId != null && db.queryForList("SELECT id FROM experience WHERE id=? AND user_id=?", Long.class, experienceId,userId).isEmpty()) throw experienceNotFound();
        String filter = "user_id=?" + (experienceId == null ? "" : " AND experience_id=?") + (jobRoleId == null ? "" : " AND job_role_id=?");
        var args = new java.util.ArrayList<Object>(); args.add(userId);
        if (experienceId != null) args.add(experienceId);
        if (jobRoleId != null) args.add(jobRoleId);
        long total = db.queryForObject("SELECT COUNT(*) FROM checkin WHERE " + filter, Long.class, args.toArray());
        args.add(size); args.add(page * size);
        List<Long> ids = db.queryForList("SELECT id FROM checkin WHERE " + filter + " ORDER BY done_date DESC,id DESC LIMIT ? OFFSET ?", Long.class,args.toArray());
        return new PageResponse<>(ids.stream().map(id -> get(userId,id)).toList(),page,size,total);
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

    /** 체크인 하나를 지울 때 함께 사라질 챌린지 인증 수와 챌린지 수. 세는 규칙은 ExperienceService.deletionImpact 와 같다. */
    public record DeletionImpact(int challengeCertificationCount, int challengeCount) {}

    @Transactional(readOnly = true)
    public DeletionImpact deletionImpact(long userId, long id) {
        get(userId, id);
        return db.queryForObject("""
                SELECT COUNT(*), COUNT(DISTINCT pp.challenge_id)
                FROM certification ct
                  JOIN participation pp ON pp.id = ct.participation_id AND pp.user_id = ? AND pp.status = 'JOINED'
                  JOIN challenge ch ON ch.id = pp.challenge_id AND ch.deleted = FALSE
                  JOIN checkin ck ON ct.activity_type = 'CHECKIN' AND ck.id = ct.activity_id
                WHERE ck.id = ? AND ck.user_id = ?
                  AND ck.done_date BETWEEN ch.start_date AND ch.end_date AND ck.done_date <= ?
                """, (rs, n) -> new DeletionImpact(rs.getInt(1), rs.getInt(2)), userId, id, userId, LocalDate.now(ZoneId.of("Asia/Seoul")));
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
    private static ApiException bad() { return new ApiException(HttpStatus.BAD_REQUEST,"VALIDATION_FAILED","입력값을 확인해 주세요."); }
    private static ApiException notFound() { return ApiException.notFound("CHECKIN_NOT_FOUND","체크인을 찾을 수 없어요."); }
    private static ApiException experienceNotFound() { return ApiException.notFound("EXPERIENCE_NOT_FOUND","경험 기록을 찾을 수 없어요."); }
}
