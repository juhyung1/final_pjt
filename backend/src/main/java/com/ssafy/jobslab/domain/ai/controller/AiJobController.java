package com.ssafy.jobslab.domain.ai.controller;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CreateRequest;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.QuotaResponse;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.AiJobSeenRequest;
import com.ssafy.jobslab.domain.notification.service.NotificationService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;

/** API 명세 2.6 AI 작업 (F1316 브리핑, F1317 실험 제안). 회원 전용이고 본인 작업만 보인다. 화면은 2초마다 최대 60초 조회한다. */
@Tag(name = "AI 작업")
@RestController
@RequestMapping("/api/ai-jobs")
public class AiJobController {

	private final AiJobService aiJobService;
	private final NotificationService notifications;
	private final CurrentUser currentUser;

	public AiJobController(AiJobService aiJobService, NotificationService notifications, CurrentUser currentUser) {
		this.aiJobService = aiJobService;
		this.notifications = notifications;
		this.currentUser = currentUser;
	}

	@Operation(summary = "AI 작업 요청", description = "feature=BRIEFING(snapshotId 필수), EXPERIMENT(snapshotId·jobRoleId 필수), RETRO(experimentId 필수) 또는 POSTING_HELPER(postingId 필수, S-20 공고 도우미), COVER_DRAFT·COVER_REVIEW·COVER_REWRITE(postingId·questions 필수, S-35 자소서 초안·첨삭, 첨삭은 문항마다 text 도, COVER_REWRITE 는 text 와 보완 답변 answers[{key,question,answer}] 도, experienceIds 는 선택: 주면 그 경험만 쓰고 없으면 최근 15건), SKILL_TAG(experienceId 필수, B1 경험→역량 추천, 결과는 GET /api/experiences/{id}/skill-tags), JOB_COMPARE(jobRoleIds 필수: 서로 다른 직무 id 두 개, D4 직무 비교, 작은 id 가 a). "
			+ "응답은 조회와 같은 모양이다. 같은 Idempotency-Key 면 처음 만든 작업을 준다. 하루 한도를 넘으면 429 AI_RATE_LIMITED(운영자는 한도 없음).")
	@PostMapping
	@ResponseStatus(HttpStatus.ACCEPTED)
	public JobResponse create(Authentication authentication, @Valid @RequestBody CreateRequest request,
			@RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey) {
		return aiJobService.create(currentUser.requireId(authentication), request, idempotencyKey);
	}

	@Operation(summary = "오늘 남은 AI 횟수", description = "하루 한도(limit), 오늘 쓴 횟수(used), 남은 횟수(remaining, 0 미만 없음), 다음 한국 시간 자정(resetsAt). "
			+ "세는 규칙은 AI 작업 요청의 한도 검사와 같아서 remaining 이 0이면 다음 요청이 429 AI_RATE_LIMITED 다. unlimited 가 true(운영자)면 한도를 받지 않는다. AI 를 부르지 않는다.")
	@GetMapping("/quota")
	public QuotaResponse quota(Authentication authentication) {
		return aiJobService.quota(currentUser.requireId(authentication));
	}

	@Operation(summary = "AI 작업 조회", description = "result 는 SUCCEEDED 일 때만, error{code,message} 는 FAILED 일 때만. "
			+ "근거 기록이 지워진 분석의 브리핑은 FAILED·ANALYSIS_INVALIDATED 로 숨긴다.")
	@GetMapping("/{id}")
	public JobResponse get(Authentication authentication, @PathVariable long id) {
		return aiJobService.get(currentUser.requireId(authentication), id);
	}

	@Operation(summary = "AI 작업 결과를 화면에서 받았다는 신호", description = "화면이 SUCCEEDED·FAILED 를 받았을 때 보낸다. 그 작업의 안 읽은 완료·실패 알림을 읽음으로 하고, 알림이 아직 없으면 이번 시도의 알림을 읽음 상태로 저장되게 한다. "
			+ "본문 finishedAt(선택)이 지금 완료 시각과 다르면 지난 시도의 신호라 무시한다. 진행 중이면 아무 일도 하지 않는다. 항상 204, 남의 작업은 404.")
	@PostMapping("/{id}/seen")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void seen(Authentication authentication, @PathVariable long id, @RequestBody(required = false) AiJobSeenRequest request) {
		notifications.markAiJobSeen(currentUser.requireId(authentication), id, request == null ? null : request.finishedAt());
	}

	@Operation(summary = "AI 작업 중단", description = "진행 중(PENDING·RUNNING)이면 FAILED(error.code=AI_JOB_CANCELLED)로 끝내고 결과·알림을 만들지 않는다. 이미 끝난 작업은 상태를 바꾸지 않고, "
			+ "중단 직전에 성공했으면 그 완료 알림만 읽음으로 한다. 응답은 조회와 같은 모양이다. 하루 한도는 돌려주지 않지만 retry 로 다시 시도해도 더 세지 않는다. 남의 작업은 404.")
	@PostMapping("/{id}/cancel")
	public JobResponse cancel(Authentication authentication, @PathVariable long id) {
		long userId = currentUser.requireId(authentication);
		JobResponse job = aiJobService.cancel(userId, id);
		if ("SUCCEEDED".equals(job.status())) {
			notifications.markAiJobSeen(userId, id, null);
		}
		return job;
	}

	@Operation(summary = "AI 작업 재시도", description = "FAILED 작업만. 아니면 409 AI_JOB_NOT_RETRYABLE.")
	@PostMapping("/{id}/retry")
	@ResponseStatus(HttpStatus.ACCEPTED)
	public JobResponse retry(Authentication authentication, @PathVariable long id) {
		return aiJobService.retry(currentUser.requireId(authentication), id);
	}

}
