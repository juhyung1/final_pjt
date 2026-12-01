package com.ssafy.jobslab.domain.posting.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.ssafy.jobslab.domain.posting.dto.LivePostingResponse;
import com.ssafy.jobslab.domain.posting.service.LivePostingService;

/** API 명세 2.8 실시간 공공기관 공고 (JL03). 등록 공고 /api/postings 는 따로 만든다. */
@Tag(name = "공고")
@RestController
@RequestMapping("/api/postings")
public class LivePostingController {

	private final LivePostingService livePostingService;

	public LivePostingController(LivePostingService livePostingService) {
		this.livePostingService = livePostingService;
	}

	@Operation(summary = "실시간 공공기관 공고",
			description = "공개. NCS R600020(정보통신) 진행 중 공고, 마감 임박순. 10분 캐시. "
					+ "외부 호출이 실패하면 마지막 성공 데이터를 stale=true 로 준다. 받은 적이 없으면 503 LIVE_POSTINGS_UNAVAILABLE.")
	@GetMapping("/live")
	public LivePostingResponse getLivePostings(@RequestParam(required = false) String keyword) {
		return livePostingService.getLivePostings(keyword);
	}

}
