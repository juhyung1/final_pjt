package com.ssafy.jobslab.domain.mentor.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.AdminItem;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.RejectRequest;
import com.ssafy.jobslab.domain.mentor.service.MentorApplyService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** 멘토 신청 — 운영자 쪽(WT-07). 운영자 전용(SecurityConfig /api/admin/**). */
@Tag(name = "운영자")
@RestController
@RequestMapping("/api/admin/mentor-applications")
public class AdminMentorApplyController {

	private final MentorApplyService service;
	private final CurrentUser currentUser;

	public AdminMentorApplyController(MentorApplyService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "멘토 신청 목록", description = "status(PENDING·APPROVED·REJECTED)로 거른다(없으면 전체). 최신순, size 1~50(기본 20). 탈퇴한 회원의 신청은 빠진다.")
	@GetMapping
	public PageResponse<AdminItem> list(@RequestParam(required = false) String status,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return service.list(status, page, size);
	}

	@Operation(summary = "멘토 신청 승인", description = "신청자를 MENTOR 로 바꾸고 멘토 지정 알림을 보낸다. 이미 처리된 신청은 409 MENTOR_APPLICATION_ALREADY_REVIEWED.")
	@PostMapping("/{id}/approve")
	public ResponseEntity<Void> approve(Authentication auth, @PathVariable long id) {
		service.approve(id, currentUser.requireId(auth));
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "멘토 신청 반려", description = "본문(reason, 200자 이하)은 없어도 된다. 신청자에게 반려 알림이 간다. 이미 처리된 신청은 409.")
	@PostMapping("/{id}/reject")
	public ResponseEntity<Void> reject(Authentication auth, @PathVariable long id,
			@Valid @RequestBody(required = false) RejectRequest request) {
		service.reject(id, currentUser.requireId(auth), request == null ? null : request.reason());
		return ResponseEntity.noContent().build();
	}
}
