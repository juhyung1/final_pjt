package com.ssafy.jobslab.domain.posting.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.ReviewItem;
import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.ReviewRequest;
import com.ssafy.jobslab.domain.posting.service.RequirementReviewService;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** API 명세 2.8 JL05 요구 역량 검수 (A-02). 운영자 전용(SecurityConfig /api/admin/**). */
@Tag(name = "운영자")
@RestController
@RequestMapping("/api/admin/requirements")
public class RequirementReviewController {

	private final RequirementReviewService service;

	public RequirementReviewController(RequirementReviewService service) {
		this.service = service;
	}

	@Operation(summary = "검수 목록", description = "reviewStatus(기본 PENDING)·postingId 로 거른다. 공고 id, 요구 id 순.")
	@GetMapping
	public PageResponse<ReviewItem> list(@RequestParam(defaultValue = "PENDING") String reviewStatus,
			@RequestParam(required = false) Long postingId, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		return service.list(reviewStatus, postingId, page, size);
	}

	@Operation(summary = "승인·수정·제외", description = "reviewStatus 는 APPROVED·EDITED·EXCLUDED. skillId 를 보내면 그 기술의 역량을 쓰고, "
			+ "competencyId 만 보내면 기술 없는 요구가 된다. 값을 바꾸면 APPROVED 로 보내도 EDITED 로 저장한다.")
	@PatchMapping("/{id}")
	public ReviewItem review(@PathVariable long id, @Valid @RequestBody ReviewRequest request) {
		return service.review(id, request);
	}

}
