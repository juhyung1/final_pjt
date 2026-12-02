package com.ssafy.jobslab.domain.auth.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.auth.dto.AdminUserDtos.RoleRequest;
import com.ssafy.jobslab.domain.auth.dto.AdminUserDtos.UserItem;
import com.ssafy.jobslab.domain.auth.service.AdminUserService;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** A-04 회원 권한 (JOB-59). 운영자 전용(SecurityConfig /api/admin/**). */
@Tag(name = "운영자")
@RestController
@RequestMapping("/api/admin/users")
public class AdminUserController {

	private final AdminUserService service;

	public AdminUserController(AdminUserService service) {
		this.service = service;
	}

	@Operation(summary = "회원 목록·검색", description = "keyword 로 loginId·nickname 부분 검색. 활성 회원만, 최근 가입순. size 1~50(기본 20).")
	@GetMapping
	public PageResponse<UserItem> list(@RequestParam(required = false) String keyword,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return service.list(keyword, page, size);
	}

	@Operation(summary = "역할 변경", description = "role 은 USER·MENTOR. 운영자(ADMIN) 회원은 바꿀 수 없다(409). 같은 역할이면 그대로 200.")
	@PatchMapping("/{id}/role")
	public UserItem changeRole(@PathVariable long id, @RequestBody RoleRequest request) {
		return service.changeRole(id, request.role());
	}

}
