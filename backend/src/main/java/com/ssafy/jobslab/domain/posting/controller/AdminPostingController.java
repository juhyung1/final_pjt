package com.ssafy.jobslab.domain.posting.controller;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.net.URI;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.domain.posting.service.AdminPostingService;

/** 운영자 공고 목록. 관리자 권한은 SecurityConfig에서 검사한다. */
@RestController
@RequestMapping("/api/admin/postings")
public class AdminPostingController {
	private final JdbcTemplate db;
	private final AdminPostingService service;
	private final CurrentUser currentUser;

	public AdminPostingController(JdbcTemplate db, AdminPostingService service, CurrentUser currentUser) {
		this.db = db;
		this.service = service;
		this.currentUser = currentUser;
	}

	public record Item(long id, String title, String company, long jobRoleId, String jobRoleName,
			LocalDate expiresAt, String evalSplit, String extractStatus) { }
	public record Page(List<Item> content, int page, int size, long totalElements) { }

	@GetMapping("/{id}")
	public AdminPostingService.Posting get(@PathVariable long id) { return service.get(id); }

	@PostMapping
	public ResponseEntity<AdminPostingService.Posting> create(Authentication auth, @RequestBody Map<String, Object> input) {
		var saved = service.create(currentUser.requireId(auth), input);
		return ResponseEntity.created(URI.create("/api/admin/postings/" + saved.id())).body(saved);
	}

	@PatchMapping("/{id}")
	public AdminPostingService.Posting update(@PathVariable long id, @RequestBody Map<String, Object> input) {
		return service.update(id, input);
	}

	@DeleteMapping("/{id}")
	public ResponseEntity<Void> delete(@PathVariable long id) {
		service.delete(id);
		return ResponseEntity.noContent().build();
	}

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	/** 공고(p)의 가장 최근 AI 추출 상태. 추출한 적이 없으면 null. */
	private static final String LATEST_EXTRACT = "(SELECT a.status FROM ai_job a WHERE a.posting_id = p.id AND a.feature = 'EXTRACT' ORDER BY a.id DESC LIMIT 1)";

	/**
	 * 목록. 선택 조건은 모두 AND 로 합친다. 조건이 없으면 전체를 최신순(id 내림차순)으로 준다.
	 * keyword: 제목·회사 부분 일치(%·_ 는 글자 그대로), jobRoleId: 직무, deadlineStatus: OPEN(마감 전, 오늘 포함)·CLOSED(마감일이 오늘 이전)·ALWAYS(마감일 없음),
	 * extractStatus: 가장 최근 AI 추출이 FAILED(실패)·SUCCEEDED(완료)·RUNNING(대기·진행), NONE(아직 추출하지 않음. 추출하지 않는 평가용은 뺀다).
	 */
	@GetMapping
	public Page list(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
			@RequestParam(required = false) String keyword, @RequestParam(required = false) Long jobRoleId,
			@RequestParam(required = false) String deadlineStatus, @RequestParam(required = false) String extractStatus) {
		if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "페이지와 크기를 확인해 주세요.");
		}
		StringBuilder where = new StringBuilder(" WHERE 1=1");
		List<Object> args = new ArrayList<>();
		String trimmed = keyword == null ? "" : keyword.trim();
		if (!trimmed.isEmpty()) {
			String like = escapeLike(trimmed);
			where.append(" AND (p.title LIKE CONCAT('%', ?, '%') ESCAPE '!' OR p.company LIKE CONCAT('%', ?, '%') ESCAPE '!')");
			args.add(like); args.add(like);
		}
		if (jobRoleId != null) { where.append(" AND p.job_role_id = ?"); args.add(jobRoleId); }
		if (deadlineStatus != null && !deadlineStatus.isBlank()) {
			switch (deadlineStatus) {
				case "OPEN" -> { where.append(" AND p.expires_at >= ?"); args.add(LocalDate.now(SEOUL)); }
				case "CLOSED" -> { where.append(" AND p.expires_at < ?"); args.add(LocalDate.now(SEOUL)); }
				case "ALWAYS" -> where.append(" AND p.expires_at IS NULL");
				default -> throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILTER", "마감 상태를 확인해 주세요.");
			}
		}
		if (extractStatus != null && !extractStatus.isBlank()) {
			switch (extractStatus) {
				case "FAILED", "SUCCEEDED" -> { where.append(" AND " + LATEST_EXTRACT + " = ?"); args.add(extractStatus); }
				case "RUNNING" -> where.append(" AND " + LATEST_EXTRACT + " IN ('PENDING','RUNNING')");
				case "NONE" -> where.append(" AND p.eval_split <> 'EVAL' AND " + LATEST_EXTRACT + " IS NULL");
				default -> throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_FILTER", "추출 상태를 확인해 주세요.");
			}
		}
		long total = db.queryForObject("SELECT COUNT(*) FROM job_posting p" + where, Long.class, args.toArray());
		List<Object> pageArgs = new ArrayList<>(args);
		pageArgs.add(size); pageArgs.add(page * size);
		List<Item> items = db.query("""
				SELECT p.id, p.title, p.company, p.job_role_id, r.name, p.expires_at, p.eval_split,
				  """ + LATEST_EXTRACT + """
				 AS extract_status
				FROM job_posting p JOIN job_role r ON r.id = p.job_role_id
				""" + where + " ORDER BY p.id DESC LIMIT ? OFFSET ?",
				(rs, n) -> new Item(rs.getLong("id"), rs.getString("title"), rs.getString("company"),
						rs.getLong("job_role_id"), rs.getString("name"), rs.getObject("expires_at", LocalDate.class),
						rs.getString("eval_split"), rs.getString("extract_status")), pageArgs.toArray());
		return new Page(items, page, size, total);
	}

	/** LIKE 패턴 문자(%, _)와 이스케이프 문자(!)를 글자 그대로 찾게 한다. 쿼리는 ESCAPE '!' 를 쓴다(회원 검색과 같은 방식). */
	static String escapeLike(String value) {
		return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
	}
}
