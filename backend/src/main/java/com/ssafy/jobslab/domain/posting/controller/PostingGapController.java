package com.ssafy.jobslab.domain.posting.controller;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.ssafy.jobslab.domain.posting.dto.PostingGapResponse;
import com.ssafy.jobslab.domain.posting.dto.RequirementStatsResponse;
import com.ssafy.jobslab.domain.posting.service.PostingGapService;
import com.ssafy.jobslab.global.auth.CurrentUser;

/**
 * API 명세 2.8 경험 공백 분석 (JL06). 회원 전용.
 * /api/postings/** 는 SecurityConfig 에서 공개라서, 로그인 확인은 CurrentUser 가 한다 (비회원 401).
 */
@Tag(name = "공고")
@RestController
@RequestMapping("/api/postings")
public class PostingGapController {

	private final PostingGapService postingGapService;
	private final CurrentUser currentUser;

	public PostingGapController(PostingGapService postingGapService, CurrentUser currentUser) {
		this.postingGapService = postingGapService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "경험 공백 분석",
			description = "회원. 직무 공고(마감 포함)의 확정된 요구 역량을 내 경험 기록과 맞춰 근거 있음 / 기록 없음으로 나눈다. "
					+ "역량마다 요구 공고 수·필수 공고 수·비율(%)을 준다. 없는 직무는 404 JOB_ROLE_NOT_FOUND.")
	@GetMapping("/gap")
	public PostingGapResponse getGap(Authentication authentication, @RequestParam long jobRoleId) {
		return postingGapService.analyze(currentUser.requireId(authentication), jobRoleId);
	}

	@Operation(summary = "직무별 요구 역량 비율",
			description = "공개. 직무 공고(마감 포함)의 확정된 요구 역량을 세어 역량마다 공고 수와 비율(%)을 준다. "
					+ "없는 직무는 404 JOB_ROLE_NOT_FOUND.")
	@GetMapping("/requirement-stats")
	public RequirementStatsResponse getRequirementStats(@RequestParam long jobRoleId) {
		return postingGapService.stats(jobRoleId);
	}

}
