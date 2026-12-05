package com.ssafy.jobslab.domain.experience.skilltag;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * B1 경험→역량 추천 결과의 조회와 수락·거절 (API 명세 2.2). 추천은 AI 작업(SKILL_TAG)이 skill_tag_suggestion 에
 * PENDING 으로 넣어 두고, 사람이 수락해야 경험의 역량 태그(experience_competency)가 된다. 거절은 기록만 남긴다.
 * ExperienceService 와 같이 JdbcTemplate 을 쓰고, 쓰는 요청은 회원 행 잠금 → 경험 행 FOR UPDATE 순서로 잠근다
 * (경험 수정·삭제와 같은 순서라 교착이 나지 않고, 수정과 엇갈려도 revision 비교가 틀리지 않는다).
 */
@Service
public class SkillTagService {

	public record DecisionRequest(String decision, Integer level) {
	}

	public record Item(long id, long competencyId, String competencyName, int suggestedLevel, String reason, int rank,
			String decision, LocalDateTime decidedAt) {
	}

	/** jobId 는 추천이 있는 가장 최근 SKILL_TAG 작업(없으면 null). stale 은 추천을 받은 뒤 경험이 고쳐졌다는 뜻이다. */
	public record Suggestions(int experienceRevision, Long jobId, boolean stale, List<Item> items) {
	}

	static final Set<String> DECISIONS = Set.of("ACCEPTED", "REJECTED");
	private static final String ITEM_SELECT = "SELECT s.id, s.competency_id, c.display_name, s.suggested_level, s.reason, s.suggestion_rank, s.decision, s.decided_at "
			+ "FROM skill_tag_suggestion s JOIN competency c ON c.id = s.competency_id ";

	private final JdbcTemplate db;
	private final AnalysisInputLock inputLock;

	public SkillTagService(JdbcTemplate db, AnalysisInputLock inputLock) {
		this.db = db;
		this.inputLock = inputLock;
	}

	@Transactional(readOnly = true)
	public Suggestions get(long userId, long experienceId) {
		Integer revision = revisionOf(userId, experienceId);
		if (revision == null) throw experienceNotFound();
		Long jobId = db.queryForObject("SELECT MAX(ai_job_id) FROM skill_tag_suggestion WHERE experience_id = ?", Long.class, experienceId);
		if (jobId == null) return new Suggestions(revision, null, false, List.of());
		List<Item> items = db.query(ITEM_SELECT + "WHERE s.experience_id = ? AND s.ai_job_id = ? ORDER BY s.suggestion_rank",
				(rs, n) -> toItem(rs), experienceId, jobId);
		// 한 작업의 추천은 모두 같은 판 번호를 적었다
		Integer suggested = db.queryForObject("SELECT MIN(experience_revision) FROM skill_tag_suggestion WHERE experience_id = ? AND ai_job_id = ?",
				Integer.class, experienceId, jobId);
		return new Suggestions(revision, jobId, suggested != null && suggested.intValue() != revision.intValue(), items);
	}

	@Transactional
	public Item decide(long userId, long experienceId, long suggestionId, DecisionRequest request) {
		if (request == null || request.decision() == null || !DECISIONS.contains(request.decision()))
			throw bad("INVALID_DECISION", "decision 은 ACCEPTED 또는 REJECTED 여야 해요.");
		if (request.level() != null && (request.level() < 1 || request.level() > 2))
			throw bad("INVALID_LEVEL", "level 은 1 또는 2 여야 해요.");

		inputLock.lock(userId);
		record Exp(int revision, LocalDate doneDate) {}
		List<Exp> exps = db.query("SELECT revision, done_date FROM experience WHERE id = ? AND user_id = ? FOR UPDATE",
				(rs, n) -> new Exp(rs.getInt(1), rs.getObject(2, LocalDate.class)), experienceId, userId);
		if (exps.isEmpty()) throw experienceNotFound();
		int revision = exps.getFirst().revision();

		record Row(long competencyId, int experienceRevision, int suggestedLevel, String decision) {}
		List<Row> rows = db.query("SELECT competency_id, experience_revision, suggested_level, decision FROM skill_tag_suggestion WHERE id = ? AND experience_id = ? FOR UPDATE",
				(rs, n) -> new Row(rs.getLong(1), rs.getInt(2), rs.getInt(3), rs.getString(4)), suggestionId, experienceId);
		if (rows.isEmpty()) throw ApiException.notFound("SKILL_TAG_SUGGESTION_NOT_FOUND", "역량 추천을 찾을 수 없어요.");
		Row row = rows.getFirst();
		if (!"PENDING".equals(row.decision()))
			throw new ApiException(HttpStatus.CONFLICT, "SUGGESTION_ALREADY_DECIDED", "이미 수락하거나 거절한 추천이에요.");
		if (row.experienceRevision() != revision)
			throw new ApiException(HttpStatus.CONFLICT, "SUGGESTION_STALE", "추천을 받은 뒤 경험이 고쳐졌어요. 역량 추천을 다시 받아 주세요.");

		if ("ACCEPTED".equals(request.decision())) {
			int level = request.level() != null ? request.level() : row.suggestedLevel();
			// 사람이 이미 붙인 같은 역량 태그가 있으면 그 수준만 바꾼다. 경험 revision 은 올리지 않는다(남은 추천이 낡은 것이 되지 않게)
			int updated = db.update("UPDATE experience_competency SET level = ? WHERE experience_id = ? AND competency_id = ?", level, experienceId, row.competencyId());
			if (updated == 0)
				db.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, ?, ?)", experienceId, row.competencyId(), level);
			// 분석 점수는 experience_competency 로 계산되므로, 태그가 바뀌면 그 경험의 날짜를 포함하는 CURRENT 분석을 STALE 로 표시한다
			// (CheckinService.markStale 과 같은 한 줄. 거절은 태그가 바뀌지 않으니 하지 않는다)
			db.update("UPDATE analysis_snapshot SET status='STALE' WHERE user_id=? AND status='CURRENT' AND ? BETWEEN period_start AND period_end", userId, exps.getFirst().doneDate());
		}
		db.update("UPDATE skill_tag_suggestion SET decision = ?, decided_at = CURRENT_TIMESTAMP WHERE id = ?", request.decision(), suggestionId);
		return db.queryForObject(ITEM_SELECT + "WHERE s.id = ?", (rs, n) -> toItem(rs), suggestionId);
	}

	private Integer revisionOf(long userId, long experienceId) {
		List<Integer> revisions = db.queryForList("SELECT revision FROM experience WHERE id = ? AND user_id = ?", Integer.class, experienceId, userId);
		return revisions.isEmpty() ? null : revisions.getFirst();
	}

	private static Item toItem(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new Item(rs.getLong(1), rs.getLong(2), rs.getString(3), rs.getInt(4), rs.getString(5), rs.getInt(6), rs.getString(7),
				rs.getObject(8, LocalDateTime.class));
	}

	private static ApiException bad(String code, String message) { return new ApiException(HttpStatus.BAD_REQUEST, code, message); }
	private static ApiException experienceNotFound() { return ApiException.notFound("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요."); }
}
