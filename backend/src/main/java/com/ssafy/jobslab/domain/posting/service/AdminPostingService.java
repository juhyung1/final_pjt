package com.ssafy.jobslab.domain.posting.service;

import java.net.URI;
import java.sql.PreparedStatement;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.error.ApiException;

@Service
public class AdminPostingService {
	private final JdbcTemplate db;
	private static final Set<String> FIELDS = Set.of("title", "company", "jobRoleId", "careerCondition",
			"sourceUrl", "body", "publishedAt", "expiresAt", "evalSplit");
	public record Posting(long id, String title, String company, long jobRoleId, String jobRoleName,
			String careerCondition, String sourceUrl, String body, LocalDate publishedAt, LocalDate expiresAt,
			String evalSplit) { }

	public AdminPostingService(JdbcTemplate db) { this.db = db; }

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
		Posting p = merge(null, input);
		validate(p);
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

	@Transactional
	public Posting update(long id, Map<String, Object> input) {
		Posting old = find(id, true);
		Posting p = merge(old, input);
		validate(p);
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

	private Posting merge(Posting old, Map<String, Object> m) {
		if (!FIELDS.containsAll(m.keySet())) throw invalid("알 수 없는 입력 항목이 있어요.");
		String title = string(m, "title", old == null ? null : old.title());
		String company = string(m, "company", old == null ? null : old.company());
		String role = string(m, "jobRoleId", old == null ? null : String.valueOf(old.jobRoleId()));
		long roleId;
		try { roleId = Long.parseLong(role); } catch (RuntimeException e) { throw invalid("직무를 선택해 주세요."); }
		return new Posting(old == null ? 0 : old.id(), title, company, roleId, null,
				string(m, "careerCondition", old == null ? "ANY" : old.careerCondition()),
				string(m, "sourceUrl", old == null ? null : old.sourceUrl()),
				string(m, "body", old == null ? null : old.body()),
				date(m, "publishedAt", old == null ? null : old.publishedAt()),
				date(m, "expiresAt", old == null ? null : old.expiresAt()),
				evalSplit(string(m, "evalSplit", old == null ? null : old.evalSplit())));
	}
	/** eval_split 은 NOT NULL 기본 'NONE' (12/03 W0-08b). null·빈 문자열(화면 "미지정")은 NONE 으로 저장한다. */
	private static String evalSplit(String value) { return value == null ? "NONE" : value; }
	private static String string(Map<String, Object> m, String key, String fallback) {
		if (!m.containsKey(key)) return fallback;
		Object value = m.get(key);
		if (value == null) return null;
		if (!(value instanceof String) && !(key.equals("jobRoleId") && value instanceof Number)) throw invalid(key + " 값을 확인해 주세요.");
		String s = value.toString();
		return key.equals("body") ? (s.isBlank() ? null : s) : (s.isBlank() ? null : s.trim());
	}
	private static LocalDate date(Map<String, Object> m, String key, LocalDate fallback) {
		String s = string(m, key, fallback == null ? null : fallback.toString());
		try { return s == null ? null : LocalDate.parse(s); } catch (DateTimeParseException e) { throw invalid("날짜를 확인해 주세요."); }
	}
	private void validate(Posting p) {
		if (p.title() == null || p.title().length() > 255 || p.company() == null || p.company().length() > 255)
			throw invalid("제목과 회사는 1~255자로 입력해 주세요.");
		if (p.jobRoleId() <= 0 || count("SELECT COUNT(*) FROM job_role WHERE id=?", p.jobRoleId()) == 0)
			throw invalid("존재하는 직무를 선택해 주세요.");
		if (p.careerCondition() == null || !Set.of("ANY", "NEWCOMER", "EXPERIENCED").contains(p.careerCondition())) throw invalid("경력 조건을 확인해 주세요.");
		if (!Set.of("TUNE", "EVAL", "NONE").contains(p.evalSplit())) throw invalid("공고 구분을 확인해 주세요.");
		if (p.sourceUrl() != null) {
			try {
				URI uri = URI.create(p.sourceUrl());
				if (p.sourceUrl().length() > 2048 || !("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme())) || uri.getHost() == null) throw new IllegalArgumentException();
			} catch (IllegalArgumentException e) { throw invalid("올바른 공고 원문 URL을 입력해 주세요."); }
		}
		if (p.publishedAt() != null && p.expiresAt() != null && p.expiresAt().isBefore(p.publishedAt()))
			throw invalid("마감일은 게시일보다 빠를 수 없어요.");
	}
}
