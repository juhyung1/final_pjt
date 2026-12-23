package com.ssafy.jobslab.domain.admin.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.admin.dto.AdminDashboardDtos.Dashboard;
import com.ssafy.jobslab.domain.admin.service.AdminDashboardService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 운영자 대시보드(WT-07). 운영자 전용(SecurityConfig /api/admin/**). */
@Tag(name = "운영자")
@RestController
@RequestMapping("/api/admin/dashboard")
public class AdminDashboardController {

	private final AdminDashboardService service;

	public AdminDashboardController(AdminDashboardService service) {
		this.service = service;
	}

	@Operation(summary = "운영자 대시보드", description = "가입자·오늘 활성 사용자·오늘 AI 호출 집계·최근 7일 일별 호출 수·처리할 일 건수. 숫자만 담는다(Asia/Seoul 기준).")
	@GetMapping
	public Dashboard get() {
		return service.dashboard();
	}

}
