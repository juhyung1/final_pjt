package com.ssafy.jobslab.domain.analysis.controller;

import java.net.URI;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisCreateRequest;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.dto.CompareResponse;
import com.ssafy.jobslab.domain.analysis.dto.EvidenceResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

/** API 명세 2.5 2축 분석 (F1305·JL07·JL10). 모두 회원 전용이고 본인 분석만 보인다. */
@Tag(name = "2축 분석")
@RestController
@RequestMapping("/api/analyses")
public class AnalysisController {

	private final AnalysisService analysisService;
	private final CurrentUser currentUser;

	public AnalysisController(AnalysisService analysisService, CurrentUser currentUser) {
		this.analysisService = analysisService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "분석 실행", description = "기간 안의 경험·체크아웃으로 직무별 경험·선호 점수와 4분면을 만든다. "
			+ "같은 Idempotency-Key 면 처음 만든 분석을 돌려준다. 잘못된 기간은 400 INVALID_PERIOD.")
	@PostMapping
	public ResponseEntity<AnalysisResponse> create(Authentication authentication,
			@Valid @RequestBody AnalysisCreateRequest request,
			@RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey) {
		AnalysisResponse response = analysisService.create(currentUser.requireId(authentication), request,
				idempotencyKey);
		return ResponseEntity.created(URI.create("/api/analyses/" + response.id())).body(response);
	}

	@Operation(summary = "분석 이력", description = "최신순.")
	@GetMapping
	public PageResponse<AnalysisResponse> getHistory(Authentication authentication,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return analysisService.getHistory(currentUser.requireId(authentication), page, size);
	}

	@Operation(summary = "최신 분석", description = "분석한 적이 없으면 404 ANALYSIS_NOT_FOUND.")
	@GetMapping("/latest")
	public AnalysisResponse getLatest(Authentication authentication) {
		return analysisService.getLatest(currentUser.requireId(authentication));
	}

	@Operation(summary = "전후 비교", description = "두 분석의 직무별 두 축·4분면 전·후와, 후 분석에만 있는 새 근거. "
			+ "실험의 beforeSnapshotId·afterSnapshotId 를 넣는다. 남의 분석이나 없는 분석은 404 ANALYSIS_NOT_FOUND.")
	@GetMapping("/compare")
	public CompareResponse compare(Authentication authentication, @RequestParam long before,
			@RequestParam long after) {
		return analysisService.compare(currentUser.requireId(authentication), before, after);
	}

	@Operation(summary = "분석 상세", description = "없거나 다른 사람의 분석이면 404 ANALYSIS_NOT_FOUND.")
	@GetMapping("/{id}")
	public AnalysisResponse getAnalysis(Authentication authentication, @PathVariable long id) {
		return analysisService.getAnalysis(currentUser.requireId(authentication), id);
	}

	@Operation(summary = "직무별 근거", description = "점수에 쓰인 경험(역량 태그)과 체크아웃. 분석에 없는 직무는 404 JOB_ROLE_NOT_FOUND.")
	@GetMapping("/{id}/roles/{jobRoleId}/evidence")
	public EvidenceResponse getEvidence(Authentication authentication, @PathVariable long id,
			@PathVariable long jobRoleId) {
		return analysisService.getEvidence(currentUser.requireId(authentication), id, jobRoleId);
	}

}
