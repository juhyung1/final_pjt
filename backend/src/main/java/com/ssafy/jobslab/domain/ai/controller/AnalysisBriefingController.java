package com.ssafy.jobslab.domain.ai.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * 받은 AI 브리핑 다시 보기 (QA D-19, WT-07). 회원 전용이고 본인 분석만 본다.
 * analysis 도메인이 ai 도메인에 기대지 않도록 경로만 /api/analyses 를 쓰고 코드는 ai 도메인에 둔다.
 */
@Tag(name = "AI 작업")
@RestController
@RequestMapping("/api/analyses")
public class AnalysisBriefingController {

	private final AiJobService aiJobService;
	private final CurrentUser currentUser;

	public AnalysisBriefingController(AiJobService aiJobService, CurrentUser currentUser) {
		this.aiJobService = aiJobService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "분석의 AI 브리핑 조회",
			description = "회원. 이 분석에서 가장 최근에 요청한 BRIEFING 작업을 GET /api/ai-jobs/{id} 와 같은 모양으로 준다"
					+ "(상태는 PENDING·RUNNING·SUCCEEDED·FAILED 그대로, 근거 기록이 지워진 분석은 FAILED·ANALYSIS_INVALIDATED 로 숨김). "
					+ "요청한 작업이 없으면 204. 없거나 남의 분석이면 404 ANALYSIS_NOT_FOUND. AI 를 부르지 않고 하루 한도도 쓰지 않는다.")
	@GetMapping("/{id}/briefing")
	public ResponseEntity<JobResponse> getBriefing(Authentication authentication, @PathVariable long id) {
		return aiJobService.findLatestBriefing(currentUser.requireId(authentication), id)
				.map(ResponseEntity::ok)
				.orElseGet(() -> ResponseEntity.noContent().build());
	}

}
