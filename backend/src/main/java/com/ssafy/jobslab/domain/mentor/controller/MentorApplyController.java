package com.ssafy.jobslab.domain.mentor.controller;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.ApplyRequest;
import com.ssafy.jobslab.domain.mentor.dto.MentorApplyDtos.MyApplication;
import com.ssafy.jobslab.domain.mentor.service.MentorApplyService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** 멘토 신청 — 회원 쪽(WT-07). 회원 전용(/api/** 규칙)이고 POST 는 CSRF 가 필요하다. */
@Tag(name = "멘토 신청")
@RestController
@RequestMapping("/api/mentor-applications")
public class MentorApplyController {

	private final MentorApplyService service;
	private final CurrentUser currentUser;

	public MentorApplyController(MentorApplyService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "멘토 신청", description = "분야(30자)·경력 한 줄(100자)·소개(500자) 필수. 대기 중인 신청이 있으면 409 MENTOR_APPLICATION_PENDING, 멘토·운영자면 409 MENTOR_APPLICATION_NOT_ALLOWED.")
	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	public MyApplication apply(Authentication auth, @Valid @RequestBody ApplyRequest request) {
		return service.apply(currentUser.requireId(auth), request);
	}

	@Operation(summary = "내 최근 멘토 신청", description = "가장 최근 신청 한 건(status·반려 사유 포함). 신청한 적이 없으면 204.")
	@GetMapping("/me")
	public ResponseEntity<MyApplication> mine(Authentication auth) {
		return service.mine(currentUser.requireId(auth)).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
	}
}
