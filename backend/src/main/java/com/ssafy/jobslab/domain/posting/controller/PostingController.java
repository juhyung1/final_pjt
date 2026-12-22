package com.ssafy.jobslab.domain.posting.controller;

import java.util.List;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.posting.dto.PostingDtos.PostingDetail;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.PostingItem;
import com.ssafy.jobslab.domain.posting.service.PostingService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * API 명세 2.8 등록 공고 검색·상세 (JL03). 공개 API 지만 추천순·gapOnly 는 회원만 (비회원 401).
 * /api/postings/** 는 SecurityConfig 에서 공개라서, 로그인 확인은 CurrentUser 가 한다.
 */
@Tag(name = "공고")
@RestController
@RequestMapping("/api/postings")
public class PostingController {

	private final PostingService postingService;
	private final CurrentUser currentUser;

	public PostingController(PostingService postingService, CurrentUser currentUser) {
		this.postingService = postingService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "등록 공고 검색",
			description = "직무·키워드(제목·회사)·기술(skillId 를 반복해 최대 10개, 고른 기술을 모두 요구하는 공고만. requirementType REQUIRED|PREFERRED|ANY 는 각 기술의 요구 종류, 반복하면 REQUIRED 와 PREFERRED 를 함께 고를 수 있다)·경력(NEWCOMER|EXPERIENCED|ANY)·역량(competencyId, 확정된 요구에 그 역량이나 "
					+ "그 역량의 기술이 걸린 공고)으로 거른다. "
					+ "sort: deadline(기본, 마감 임박순)·latest·recommended(회원). gapOnly=true 는 회원 전용으로 내 공백 역량을 요구하는 공고만. "
					+ "마감 공고는 includeExpired=true 일 때만. alwaysOpen=true 면 마감일이 없는 상시 채용 공고만. requirements 는 확정된 요구 역량, matchRate(0~1)는 추천순에서만 채운다. "
					+ "scrapped 는 로그인한 회원이 관심 공고로 저장한 공고에서 true(비회원은 늘 false), scrapId 는 그 관심 공고의 id(없으면 null).")
	@GetMapping
	public PageResponse<PostingItem> search(Authentication authentication,
			@RequestParam(required = false) Long jobRoleId, @RequestParam(required = false) String keyword,
			@RequestParam(required = false) List<Long> skillId, @RequestParam(required = false) Long competencyId,
			@RequestParam(required = false) List<String> requirementType,
			@RequestParam(required = false) String career, @RequestParam(defaultValue = "false") boolean gapOnly,
			@RequestParam(defaultValue = "false") boolean includeExpired,
			@RequestParam(defaultValue = "false") boolean alwaysOpen,
			@RequestParam(defaultValue = PostingService.SORT_DEADLINE) String sort,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		PostingService.validate(sort, career, requirementType, skillId, page, size);
		Long userId = PostingService.needsLogin(sort, gapOnly) ? currentUser.requireId(authentication) : null;
		Long viewerId = userId != null ? userId : currentUser.findId(authentication);
		return postingService.search(userId, viewerId, jobRoleId, keyword, skillId, competencyId, requirementType,
				career, gapOnly, includeExpired, alwaysOpen, sort, page, size);
	}

	@Operation(summary = "등록 공고 상세", description = "공개. 마감 공고도 보인다. 확정된 요구 역량과 인용 문장을 준다. 없으면 404 POSTING_NOT_FOUND. "
			+ "scrapped 는 로그인한 회원이 관심 공고로 저장했으면 true(비회원은 늘 false). scrapId 는 그 관심 공고의 id(저장 안 했거나 비회원이면 null)이고 DELETE /api/scraps/{id} 로 취소한다.")
	@GetMapping("/{id:\\d+}")
	public PostingDetail get(Authentication authentication, @PathVariable long id) {
		return postingService.get(id, currentUser.findId(authentication));
	}

}
