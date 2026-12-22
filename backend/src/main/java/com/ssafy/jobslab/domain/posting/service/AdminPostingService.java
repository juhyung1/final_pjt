package com.ssafy.jobslab.domain.posting.service;

import java.net.URI;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.schedule.service.ScheduleService;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.error.ErrorResponse.FieldError;

@Service
public class AdminPostingService {
	private final JdbcTemplate db;
	private final ScheduleService schedules;
	private static final Set<String> FIELDS = Set.of("title", "company", "jobRoleId", "careerCondition",
			"sourceUrl", "body", "publishedAt", "expiresAt", "alwaysOpen", "evalSplit");
	public record Posting(long id, String title, String company, long jobRoleId, String jobRoleName,
			String careerCondition, String sourceUrl, String body, LocalDate publishedAt, LocalDate expiresAt,
			String evalSplit) { }

	public AdminPostingService(JdbcTemplate db, ScheduleService schedules) { this.db = db; this.schedules = schedules; }

	private Posting find(long id, boolean lock) {
		List<Posting> rows = db.query("""
				SELECT p.id, p.title, p.company, p.job_role_id, r.name, p.career_condition, p.source_url,
				 p.body, p.published_at, p.expires_at, p.eval_split
				FROM job_posting p JOIN job_role r ON r.id=p.job_role_id WHERE p.id=?
				""" + (lock ? " FOR UPDATE" : ""), (rs, n) -> new Posting(rs.getLong(1), rs.getString(2),
						rs.getString(3), rs.getLong(4), rs.getString(5), rs.getString(6), rs.getString(7),
						rs.getString(8), rs.getObject(9, LocalDate.class), rs.getObject(10, LocalDate.class),
						rs.getString(11)), id);
		return rows.stream().findFirst().orElseThrow(() -> ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요."));
	}
	public Posting get(long id) { return find(id, false); }

	@Transactional
	public Posting create(long userId, Map<String, Object> input) {
		Merged merged = merge(null, input);
		Posting p = merged.posting();
		validate(merged);
		var key = new GeneratedKeyHolder();
		db.update(connection -> {
			PreparedStatement ps = connection.prepareStatement("""
					INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, source_url,
					body, published_at, expires_at, eval_split, registered_by) VALUES ('MANUAL',?,?,?,?,?,?,?,?,?,?)
					""", new String[] { "id" });
			ps.setString(1, p.title()); ps.setString(2, p.company()); ps.setLong(3, p.jobRoleId());
			ps.setString(4, p.careerCondition()); ps.setString(5, p.sourceUrl()); ps.setString(6, p.body());
			ps.setObject(7, p.publishedAt()); ps.setObject(8, p.expiresAt()); ps.setString(9, p.evalSplit());
			ps.setLong(10, userId); return ps;
		}, key);
		return find(Objects.requireNonNull(key.getKey()).longValue(), false);
	}

	@Transactional(isolation = Isolation.READ_COMMITTED)
	public Posting update(long id, Map<String, Object> input) {
		// 이 공고를 저장한 회원들의 저장·취소·일정 변경(users 행 FOR UPDATE)이 끝난 뒤에 고친다. 그쪽과 같은 순서(users → 공고)로 잠근다.
		db.queryForList("SELECT id FROM users WHERE id IN (SELECT user_id FROM scrap WHERE posting_id=?) ORDER BY id FOR UPDATE", Long.class, id);
		Posting old = find(id, true);
		Merged merged = merge(old, input);
		Posting p = merged.posting();
		validate(merged);
		boolean contextChanged = !Objects.equals(old.body(), p.body()) || old.jobRoleId() != p.jobRoleId()
				|| !Objects.equals(old.title(), p.title()) || !Objects.equals(old.company(), p.company());
		if (contextChanged && count("SELECT COUNT(*) FROM ai_job WHERE posting_id=? AND feature='EXTRACT' AND status IN ('PENDING','RUNNING')", id) > 0)
			throw conflict("POSTING_EXTRACT_RUNNING", "추출이 진행 중인 공고의 내용은 수정할 수 없어요.");
		if (!Objects.equals(old.body(), p.body()) && count("SELECT COUNT(*) FROM posting_requirement WHERE posting_id=?", id) > 0)
			throw conflict("POSTING_HAS_REQUIREMENTS", "검수 항목이 있는 공고의 본문은 수정할 수 없어요.");
		db.update("""
				UPDATE job_posting SET title=?, company=?, job_role_id=?, career_condition=?, source_url=?, body=?,
				 published_at=?, expires_at=?, eval_split=? WHERE id=?
				""", p.title(), p.company(), p.jobRoleId(), p.careerCondition(), p.sourceUrl(), p.body(),
				p.publishedAt(), p.expiresAt(), p.evalSplit(), id);
		// 본문이 바뀌면 옛 본문으로 만든 AI 요약은 낡았으므로 지운다(다음 일괄 생성 때 다시 만든다).
		if (!Objects.equals(old.body(), p.body())) db.update("UPDATE job_posting SET ai_summary=NULL, ai_summary_at=NULL, ai_summary_failed_at=NULL WHERE id=?", id);
		// 관심 공고가 만든 내 일정(마감일)도 같은 트랜잭션에서 맞춘다. 마감일·제목·회사가 그대로면 일정을 건드리지 않는다.
		if (!Objects.equals(old.expiresAt(), p.expiresAt()) || !Objects.equals(old.title(), p.title()) || !Objects.equals(old.company(), p.company()))
			schedules.syncScrapDeadlines(id, p.company(), p.title(), old.expiresAt(), p.expiresAt());
		return find(id, false);
	}

	@Transactional
	public void delete(long id) {
		find(id, true);
		if (count("SELECT COUNT(*) FROM scrap WHERE posting_id=?", id) > 0
				|| count("SELECT COUNT(*) FROM posting_requirement WHERE posting_id=?", id) > 0
				|| count("SELECT COUNT(*) FROM ai_job WHERE posting_id=?", id) > 0)
			throw conflict("POSTING_IN_USE", "스크랩이나 추출 기록이 연결된 공고는 삭제할 수 없어요.");
		try { db.update("DELETE FROM job_posting WHERE id=?", id); }
		catch (DataIntegrityViolationException e) { throw conflict("POSTING_IN_USE", "다른 기록이 연결된 공고는 삭제할 수 없어요."); }
	}
	private long count(String sql, long id) { return Objects.requireNonNull(db.queryForObject(sql, Long.class, id)); }
	private static ApiException conflict(String code, String message) { return new ApiException(HttpStatus.CONFLICT, code, message); }
	private static ApiException invalid(String message) { return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_POSTING", message); }
	private static ApiException invalid(String field, String reason) {
		return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_POSTING", reason, List.of(new FieldError(field, reason)));
	}

	private static final String CHECK_FIELDS = "표시된 칸을 확인해 주세요.";

	/** 합친 결과와, 마감일을 비우는 "상시 채용"인지 여부(DB 에는 따로 저장하지 않고 expires_at NULL 로 나타낸다). */
	private record Merged(Posting posting, boolean alwaysOpen) { }

	/**
	 * 보내지 않은 칸은 기존 값을 쓰고(부분 수정), 합친 결과 전체를 검사한다.
	 * 상시 채용: alwaysOpen=true 면 마감일은 비어야 한다. alwaysOpen 을 보내지 않으면 마감일 칸도 보내지 않은 수정에서만
	 * 기존 공고의 마감일이 없는 상태를 상시 채용으로 이어 간다(마감일 칸을 null 로 보내면 비운 것이므로 상시 채용 표시가 필요하다).
	 */
	private Merged merge(Posting old, Map<String, Object> m) {
		if (!FIELDS.containsAll(m.keySet())) throw invalid("알 수 없는 입력 항목이 있어요.");
		String title = string(m, "title", old == null ? null : old.title());
		String company = string(m, "company", old == null ? null : old.company());
		String role = string(m, "jobRoleId", old == null ? null : String.valueOf(old.jobRoleId()));
		long roleId;
		try { roleId = Long.parseLong(role); } catch (RuntimeException e) { throw invalid("jobRoleId", "직무를 골라 주세요."); }
		LocalDate expiresAt = date(m, "expiresAt", old == null ? null : old.expiresAt());
		boolean alwaysOpen;
		if (m.containsKey("alwaysOpen")) {
			if (!(m.get("alwaysOpen") instanceof Boolean flag)) throw invalid("alwaysOpen", "상시 채용 값을 확인해 주세요.");
			alwaysOpen = flag;
			if (alwaysOpen && expiresAt != null && m.get("expiresAt") != null)
				throw invalid("expiresAt", "상시 채용이면 마감일을 비워 주세요.");
			if (alwaysOpen) expiresAt = null;
		} else {
			alwaysOpen = old != null && old.expiresAt() == null && !m.containsKey("expiresAt");
		}
		Posting p = new Posting(old == null ? 0 : old.id(), title, company, roleId, null,
				string(m, "careerCondition", old == null ? "ANY" : old.careerCondition()),
				string(m, "sourceUrl", old == null ? null : old.sourceUrl()),
				string(m, "body", old == null ? null : old.body()),
				date(m, "publishedAt", old == null ? null : old.publishedAt()),
				expiresAt, evalSplit(string(m, "evalSplit", old == null ? null : old.evalSplit())));
		return new Merged(p, alwaysOpen);
	}
	/** eval_split 은 NOT NULL 기본 'NONE' (12/03 W0-08b). null·빈 문자열(화면 "미지정")은 NONE 으로 저장한다. */
	private static String evalSplit(String value) { return value == null ? "NONE" : value; }
	private static String string(Map<String, Object> m, String key, String fallback) {
		if (!m.containsKey(key)) return fallback;
		Object value = m.get(key);
		if (value == null) return null;
		if (!(value instanceof String) && !(key.equals("jobRoleId") && value instanceof Number)) throw invalid(key, key + " 값을 확인해 주세요.");
		String s = value.toString();
		return key.equals("body") ? (s.isBlank() ? null : s) : (s.isBlank() ? null : s.trim());
	}
	private static LocalDate date(Map<String, Object> m, String key, LocalDate fallback) {
		String s = string(m, key, fallback == null ? null : fallback.toString());
		try { return s == null ? null : LocalDate.parse(s); } catch (DateTimeParseException e) { throw invalid(key, "날짜를 확인해 주세요."); }
	}
	/**
	 * 칸마다 오류를 모아 한 번에 돌려준다(응답 fieldErrors). 필수: 제목·회사·직무·본문·원문 링크, 마감일(상시 채용이 아니면).
	 * 게시일은 선택이고, 마감일이 게시일보다 빠른 경우만 막는다(둘 다 있을 때).
	 */
	private void validate(Merged merged) {
		Posting p = merged.posting();
		List<FieldError> errors = new ArrayList<>();
		if (p.title() == null) errors.add(new FieldError("title", "제목을 입력해 주세요."));
		else if (p.title().length() > 255) errors.add(new FieldError("title", "제목은 255자 이하로 입력해 주세요."));
		if (p.company() == null) errors.add(new FieldError("company", "회사를 입력해 주세요."));
		else if (p.company().length() > 255) errors.add(new FieldError("company", "회사는 255자 이하로 입력해 주세요."));
		if (p.jobRoleId() <= 0) errors.add(new FieldError("jobRoleId", "직무를 골라 주세요."));
		else if (count("SELECT COUNT(*) FROM job_role WHERE id=?", p.jobRoleId()) == 0)
			errors.add(new FieldError("jobRoleId", "존재하는 직무를 선택해 주세요."));
		if (p.careerCondition() == null || !Set.of("ANY", "NEWCOMER", "EXPERIENCED").contains(p.careerCondition()))
			errors.add(new FieldError("careerCondition", "경력 조건을 확인해 주세요."));
		if (!Set.of("TUNE", "EVAL", "NONE").contains(p.evalSplit())) errors.add(new FieldError("evalSplit", "공고 구분을 확인해 주세요."));
		if (p.body() == null) errors.add(new FieldError("body", "본문을 입력해 주세요."));
		if (p.sourceUrl() == null) errors.add(new FieldError("sourceUrl", "원문 링크를 입력해 주세요."));
		else if (!validUrl(p.sourceUrl())) errors.add(new FieldError("sourceUrl", "올바른 공고 원문 URL을 입력해 주세요."));
		if (p.expiresAt() == null && !merged.alwaysOpen())
			errors.add(new FieldError("expiresAt", "마감일을 입력하거나 상시 채용을 선택해 주세요."));
		else if (p.publishedAt() != null && p.expiresAt() != null && p.expiresAt().isBefore(p.publishedAt()))
			errors.add(new FieldError("expiresAt", "마감일은 게시일보다 빠를 수 없어요."));
		if (!errors.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_POSTING", CHECK_FIELDS, errors);
	}
	private static boolean validUrl(String value) {
		try {
			URI uri = URI.create(value);
			return value.length() <= 2048 && ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) && uri.getHost() != null;
		} catch (IllegalArgumentException e) { return false; }
	}
}
