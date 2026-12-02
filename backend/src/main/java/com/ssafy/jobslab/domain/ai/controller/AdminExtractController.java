package com.ssafy.jobslab.domain.ai.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** API 명세 2.8 JL05 공고 요구 역량 AI 추출. 운영자 전용(SecurityConfig /api/admin/**). */
@Tag(name = "운영자")
@RestController
public class AdminExtractController {

	private final AiJobService aiJobService;
	private final CurrentUser currentUser;

	public AdminExtractController(AiJobService aiJobService, CurrentUser currentUser) {
		this.aiJobService = aiJobService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "공고 요구 역량 AI 추출", description = "202 AI 작업(feature=EXTRACT). GET /api/ai-jobs/{id} 로 기다린다. "
			+ "성공하면 검수 전(PENDING) AI 추출을 새 결과로 바꾼다(검수한 것은 남긴다). 하루 한도는 세지 않는다. "
			+ "없는 공고 404 POSTING_NOT_FOUND, 본문 없음 409 POSTING_BODY_EMPTY.")
	@PostMapping("/api/admin/postings/{id}/extract")
	@ResponseStatus(HttpStatus.ACCEPTED)
	public JobResponse extract(Authentication authentication, @PathVariable long id,
			@RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey) {
		return aiJobService.createExtract(currentUser.requireId(authentication), id, idempotencyKey);
	}

}
