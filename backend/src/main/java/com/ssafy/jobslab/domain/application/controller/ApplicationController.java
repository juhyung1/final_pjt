package com.ssafy.jobslab.domain.application.controller;

import java.net.URI;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationItem;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.PutRequest;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.Saved;
import com.ssafy.jobslab.domain.application.service.ApplicationService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL19 지원 상태 관리 (WD-04). 모두 회원 전용이고 변경 요청은 CSRF 가 필요하다.
 * GET /api/postings/{postingId}/application 은 /api/postings/** GET 공개 규칙에 걸리므로 SecurityConfig 에서 회원만 받게 먼저 막는다.
 * 남의 지원 상태는 경로에 id 가 없어 만날 수 없다(항상 로그인한 사람의 행만 본다). 표시만 하고 분석 점수·AI 브리핑에는 쓰지 않는다.
 */
@Tag(name = "지원 상태")
@RestController
public class ApplicationController {

	private final ApplicationService service;
	private final CurrentUser currentUser;

	public ApplicationController(ApplicationService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "이 공고의 내 지원 상태", description = "없으면 404 APPLICATION_NOT_FOUND, 없는 공고는 404 POSTING_NOT_FOUND.")
	@GetMapping("/api/postings/{postingId:\\d+}/application")
	public ApplicationItem get(Authentication auth, @PathVariable long postingId) {
		return service.get(currentUser.requireId(auth), postingId);
	}

	@Operation(summary = "지원 상태 저장(없으면 만들고 있으면 바꿈)",
			description = "status(PLANNED·APPLIED·INTERVIEW·OFFER·REJECTED 필수)·memo(500자)·appliedAt(yyyy-MM-dd, PLANNED 에는 불가)을 통째로 저장한다. "
					+ "새로 만들면 201(Location), 바꾸면 200. 400 INVALID_STATUS·INVALID_APPLIED_AT·VALIDATION_FAILED, 없는 공고 404 POSTING_NOT_FOUND.")
	@PutMapping("/api/postings/{postingId:\\d+}/application")
	public ResponseEntity<ApplicationItem> put(Authentication auth, @PathVariable long postingId, @Valid @RequestBody PutRequest request) {
		Saved saved = service.put(currentUser.requireId(auth), postingId, request);
		if (saved.created()) {
			return ResponseEntity.created(URI.create("/api/postings/" + postingId + "/application")).body(saved.application());
		}
		return ResponseEntity.ok(saved.application());
	}

	@Operation(summary = "지원 상태 지우기", description = "이미 없어도 204 다(두 번 눌러도 같은 결과).")
	@DeleteMapping("/api/postings/{postingId:\\d+}/application")
	public ResponseEntity<Void> delete(Authentication auth, @PathVariable long postingId) {
		service.delete(currentUser.requireId(auth), postingId);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "내 지원 현황", description = "수정이 최근인 순서. includeLive=true 면 실시간 공공기관 공고의 지원 상태도 함께 준다(postingId 는 null, livePostingId 가 있다). status 를 주면 그 상태만. page 기본 0, size 기본 20(1~50), 범위 밖 400 INVALID_PAGE, 모르는 status 400 INVALID_STATUS.")
	@GetMapping("/api/applications")
	public PageResponse<ApplicationItem> list(Authentication auth, @RequestParam(required = false) String status,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size,
			@RequestParam(defaultValue = "false") boolean includeLive) {
		return service.list(currentUser.requireId(auth), status, page, size, includeLive);
	}

}
