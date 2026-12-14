package com.ssafy.jobslab.domain.ai.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.ai.service.AssistantSettingService;
import com.ssafy.jobslab.domain.ai.service.AssistantSettingService.Status;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.error.ApiException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 운영자 설정: AI 챗봇 스위치. 운영자 전용(SecurityConfig /api/admin/**, 그 외는 403). */
@Tag(name = "운영자")
@RestController
@RequestMapping("/api/admin/settings/assistant")
public class AdminSettingController {

	/** enabled 는 null 이면 400 으로 막는다(Boolean 래퍼). */
	public record SwitchRequest(Boolean enabled) {
	}

	private final AssistantSettingService service;
	private final CurrentUser currentUser;

	public AdminSettingController(AssistantSettingService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "AI 챗봇 스위치 조회", description = "enabled 는 운영자 스위치(행이 없으면 false), keyConfigured 는 AI 키 설정 여부, "
			+ "active 는 지금 회원에게 열려 있는지(스위치 ON + 키 있음 + AI_ASSISTANT_ENABLED 가 false 가 아님)다. 키 값은 주지 않는다.")
	@GetMapping
	public Status get() {
		return service.status();
	}

	@Operation(summary = "AI 챗봇 스위치 변경", description = "body {enabled:boolean}. 키가 없어도 값은 저장하지만 열리지는 않는다. enabled 가 없으면 400 INVALID_ENABLED.")
	@PutMapping
	public Status put(Authentication authentication, @RequestBody SwitchRequest request) {
		if (request == null || request.enabled() == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_ENABLED", "enabled 는 true 또는 false 로 주세요.");
		}
		return service.setEnabled(request.enabled(), currentUser.requireId(authentication));
	}

}
