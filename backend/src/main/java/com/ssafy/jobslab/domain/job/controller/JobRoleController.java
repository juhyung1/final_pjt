package com.ssafy.jobslab.domain.job.controller;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

import com.ssafy.jobslab.domain.job.dto.BaselineResponse;
import com.ssafy.jobslab.domain.job.dto.CompetencyResponse;
import com.ssafy.jobslab.domain.job.dto.JobRoleDetailResponse;
import com.ssafy.jobslab.domain.job.dto.JobRoleSummaryResponse;
import com.ssafy.jobslab.domain.job.service.JobRoleService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

/** API 명세 2.4 직무·역량 사전 (JL02). 기술 목록 /api/skills 는 W2-09 에서 붙인다. */
@Tag(name = "직무·역량 사전")
@RestController
@RequestMapping("/api")
public class JobRoleController {

	private final JobRoleService jobRoleService;
	private final CurrentUser currentUser;

	public JobRoleController(JobRoleService jobRoleService, CurrentUser currentUser) {
		this.jobRoleService = jobRoleService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "직무 목록", description = "공개. 이름·하는 일·핵심 역량에서 keyword 를 찾는다.")
	@GetMapping("/job-roles")
	public PageResponse<JobRoleSummaryResponse> getJobRoles(@RequestParam(required = false) String keyword) {
		return PageResponse.single(jobRoleService.getJobRoles(keyword));
	}

	@Operation(summary = "직무 상세", description = "공개. 없는 id 면 404 JOB_ROLE_NOT_FOUND.")
	@GetMapping("/job-roles/{id}")
	public JobRoleDetailResponse getJobRole(@PathVariable long id) {
		return jobRoleService.getJobRole(id);
	}

	@Operation(summary = "직무 기준선 대비 내 기록", description = "회원 전용. 기준선 능력단위가 내 경험에 태그된 역량의 "
			+ "능력단위와 같으면 MY_RECORD, 아니면 UNCONFIRMED. 역량 사전에 없는 단위는 늘 UNCONFIRMED.")
	@GetMapping("/job-roles/{id}/baseline")
	public BaselineResponse getBaseline(Authentication authentication, @PathVariable long id) {
		return jobRoleService.getBaseline(id, currentUser.requireId(authentication));
	}

	@Operation(summary = "역량 목록", description = "회원 전용(경험 태그 선택용). jobRoleId 로 직무의 핵심 역량만 거른다.")
	@GetMapping("/competencies")
	public PageResponse<CompetencyResponse> getCompetencies(@RequestParam(required = false) Long jobRoleId,
			@RequestParam(required = false) String keyword) {
		return PageResponse.single(jobRoleService.getCompetencies(jobRoleId, keyword));
	}

}
