package com.ssafy.jobslab.domain.posting.controller;

import java.time.LocalDate;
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

	@GetMapping
	public Page list(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "페이지와 크기를 확인해 주세요.");
		}
		long total = db.queryForObject("SELECT COUNT(*) FROM job_posting", Long.class);
		List<Item> items = db.query("""
				SELECT p.id, p.title, p.company, p.job_role_id, r.name, p.expires_at, p.eval_split,
				  (SELECT a.status FROM ai_job a WHERE a.posting_id = p.id AND a.feature = 'EXTRACT'
				   ORDER BY a.id DESC LIMIT 1) AS extract_status
				FROM job_posting p JOIN job_role r ON r.id = p.job_role_id
				ORDER BY p.id DESC LIMIT ? OFFSET ?
				""", (rs, n) -> new Item(rs.getLong("id"), rs.getString("title"), rs.getString("company"),
						rs.getLong("job_role_id"), rs.getString("name"), rs.getObject("expires_at", LocalDate.class),
						rs.getString("eval_split"), rs.getString("extract_status")), size, page * size);
		return new Page(items, page, size, total);
	}
}
