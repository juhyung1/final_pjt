package com.ssafy.jobslab.domain.experiment.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.AcceptRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.CreateRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ExperimentResponse;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ProposalListResponse;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.RetrospectiveRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.StatusRequest;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.UpdateRequest;
import com.ssafy.jobslab.domain.experiment.service.ExperimentService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** API 명세 2.7 실험·회고 (JL08·JL09). 회원 전용이고 본인 것만 보인다. */
@Tag(name = "실험")
@RestController
public class ExperimentController {

	private final ExperimentService experimentService;
	private final CurrentUser currentUser;

	public ExperimentController(ExperimentService experimentService, CurrentUser currentUser) {
		this.experimentService = experimentService;
		this.currentUser = currentUser;
	}

	@Operation(summary = "AI 실험 제안 목록", description = "POST /api/ai-jobs (feature=EXPERIMENT) 가 SUCCEEDED 된 뒤 부른다. "
			+ "아직 안 끝났으면 409 AI_JOB_NOT_SUCCEEDED, 근거가 지워진 분석이면 409 ANALYSIS_INVALIDATED.")
	@GetMapping("/api/experiment-proposals")
	public ProposalListResponse listProposals(Authentication authentication, @RequestParam long aiJobId) {
		return experimentService.listProposals(currentUser.requireId(authentication), aiJobId);
	}

	@Operation(summary = "제안 수락", description = "고칠 값만 보낸다(본문 생략 가능). 한 제안에서는 실험이 하나만 생기고, "
			+ "다시 수락하면 처음 만든 실험을 준다.")
	@PostMapping("/api/experiment-proposals/{id}/accept")
	@ResponseStatus(HttpStatus.CREATED)
	public ExperimentResponse accept(Authentication authentication, @PathVariable long id,
			@Valid @RequestBody(required = false) AcceptRequest request,
			@RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey) {
		return experimentService.accept(currentUser.requireId(authentication), id, request, idempotencyKey);
	}

	@Operation(summary = "실험 직접 작성", description = "PLANNED 로 만든다.")
	@PostMapping("/api/experiments")
	@ResponseStatus(HttpStatus.CREATED)
	public ExperimentResponse create(Authentication authentication, @Valid @RequestBody CreateRequest request) {
		return experimentService.create(currentUser.requireId(authentication), request);
	}

	@Operation(summary = "실험 목록", description = "최신순. status 로 거를 수 있다.")
	@GetMapping("/api/experiments")
	public PageResponse<ExperimentResponse> list(Authentication authentication,
			@RequestParam(required = false) String status, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		return experimentService.list(currentUser.requireId(authentication), status, page, size);
	}

	@Operation(summary = "실험 상세")
	@GetMapping("/api/experiments/{id}")
	public ExperimentResponse get(Authentication authentication, @PathVariable long id) {
		return experimentService.get(currentUser.requireId(authentication), id);
	}

	@Operation(summary = "계획 수정", description = "PLANNED 일 때만. 아니면 409 EXPERIMENT_NOT_EDITABLE.")
	@PatchMapping("/api/experiments/{id}")
	public ExperimentResponse update(Authentication authentication, @PathVariable long id,
			@Valid @RequestBody UpdateRequest request) {
		return experimentService.update(currentUser.requireId(authentication), id, request);
	}

	@Operation(summary = "시작·중단", description = "PLANNED→IN_PROGRESS(시작 시점 분석을 beforeSnapshotId 로), "
			+ "IN_PROGRESS→STOPPED. 그 밖은 409 INVALID_STATUS_TRANSITION, COMPLETED 는 409 RETROSPECTIVE_REQUIRED.")
	@PatchMapping("/api/experiments/{id}/status")
	public ExperimentResponse changeStatus(Authentication authentication, @PathVariable long id,
			@Valid @RequestBody StatusRequest request) {
		return experimentService.changeStatus(currentUser.requireId(authentication), id, request);
	}

	@Operation(summary = "회고 저장·완료", description = "IN_PROGRESS 실험의 회고를 저장하고 COMPLETED 로 바꾸며 재분석(afterSnapshotId)을 "
			+ "만든다. 이미 완료됐고 같은 회고면 200, 다르면 409 EXPERIMENT_NOT_IN_PROGRESS.")
	@PutMapping("/api/experiments/{id}/retrospective")
	public ExperimentResponse saveRetrospective(Authentication authentication, @PathVariable long id,
			@Valid @RequestBody RetrospectiveRequest request) {
		return experimentService.saveRetrospective(currentUser.requireId(authentication), id, request);
	}

	@Operation(summary = "'후' 분석 다시 만들기", description = "COMPLETED 실험의 afterSnapshotId 를 지금 기준(시작 때 분석의 시작일 ~ 오늘)의 "
			+ "새 분석으로 바꾼다. 회고는 점수에 쓰이지 않아서, 완료한 뒤 기록한 경험·체크아웃을 전후 비교에 넣을 때 쓴다. "
			+ "beforeSnapshotId 와 회고는 그대로다. 지금 '후' 분석이 이미 CURRENT 이고 기간 끝이 오늘이면 새로 만들지 않고 "
			+ "200 으로 그대로 준다. 완료되지 않은 실험은 409 EXPERIMENT_NOT_COMPLETED, 남의 실험은 404.")
	@PostMapping("/api/experiments/{id}/after-snapshot")
	public ExperimentResponse rebuildAfterSnapshot(Authentication authentication, @PathVariable long id) {
		return experimentService.rebuildAfterSnapshot(currentUser.requireId(authentication), id);
	}

	@Operation(summary = "실험 삭제", description = "회고도 함께 지운다. 게시글에 연결돼 있으면 409 EXPERIMENT_REFERENCED.")
	@DeleteMapping("/api/experiments/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(Authentication authentication, @PathVariable long id) {
		experimentService.delete(currentUser.requireId(authentication), id);
	}

}
