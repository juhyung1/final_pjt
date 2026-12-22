package com.ssafy.jobslab.domain.posting.controller;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.ssafy.jobslab.domain.posting.dto.LivePostingDetail;
import com.ssafy.jobslab.domain.posting.dto.LivePostingResponse;
import com.ssafy.jobslab.domain.posting.service.LivePostingService;
import com.ssafy.jobslab.domain.posting.service.LiveScrapService;
import com.ssafy.jobslab.global.auth.CurrentUser;

/** API 명세 2.8 실시간 공공기관 공고 (JL03). 등록 공고 /api/postings 는 따로 만든다. */
@Tag(name = "공고")
@RestController
@RequestMapping("/api/postings")
public class LivePostingController {

	private final LivePostingService livePostingService;
	private final LiveScrapService liveScraps;
	private final CurrentUser currentUser;

	public LivePostingController(LivePostingService livePostingService, LiveScrapService liveScraps,
			CurrentUser currentUser) {
		this.livePostingService = livePostingService;
		this.liveScraps = liveScraps;
		this.currentUser = currentUser;
	}

	@Operation(summary = "실시간 공공기관 공고",
			description = "공개. NCS R600020(정보통신) 진행 중 공고, 마감 임박순. 10분 캐시. "
					+ "외부 호출이 실패하면 마지막 성공 데이터를 stale=true 로 준다. 받은 적이 없으면 503 LIVE_POSTINGS_UNAVAILABLE.")
	@GetMapping("/live")
	public LivePostingResponse getLivePostings(Authentication auth, @RequestParam(required = false) String keyword) {
		LivePostingResponse response = livePostingService.getLivePostings(keyword);
		Long userId = currentUser.findId(auth);
		return userId == null ? response : response.markScrapped(liveScraps.savedPostingIds(userId));
	}

	@Operation(summary = "실시간 공공기관 공고 상세",
			description = "공개. 로그인하면 관심 저장 여부를 함께 준다. 목록에서 빠진 공고는 저장한 회원에게만 저장 때의 사본을 주고, "
					+ "그 밖에는 404 LIVE_POSTING_NOT_FOUND.")
	@GetMapping("/live/{id:\\d+}")
	public LivePostingDetail getLivePosting(Authentication auth, @PathVariable long id) {
		return liveScraps.detail(currentUser.findId(auth), id);
	}

}
