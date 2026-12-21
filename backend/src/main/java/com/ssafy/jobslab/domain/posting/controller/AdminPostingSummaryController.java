package com.ssafy.jobslab.domain.posting.controller;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.ai.service.PostingSummaryService;
import com.ssafy.jobslab.domain.ai.service.PostingSummaryService.Result;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 운영자 공고 AI 3줄 요약 일괄 생성 (WT-07). 운영자 전용(SecurityConfig /api/admin/**). */
@Tag(name = "운영자")
@RestController
public class AdminPostingSummaryController {

	private final PostingSummaryService service;

	public AdminPostingSummaryController(PostingSummaryService service) {
		this.service = service;
	}

	@Operation(summary = "공고 AI 요약 일괄 생성", description = "본문이 있고 요약이 없는 공고를 최신순으로 limit 개(기본 20, 1~50) 요약한다. "
			+ "회원 AI 한도를 쓰지 않는다. 건별 실패는 건너뛰고 {requested, generated, failed} 로 센다. limit 범위 밖 400 INVALID_LIMIT.")
	@PostMapping("/api/admin/postings/summaries/generate")
	public Result generate(@RequestParam(defaultValue = "20") int limit) {
		return service.generate(limit);
	}
}
