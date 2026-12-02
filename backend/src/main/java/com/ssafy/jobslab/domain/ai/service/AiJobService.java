package com.ssafy.jobslab.domain.ai.service;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Objects;
import java.util.UUID;

import org.springframework.core.task.TaskExecutor;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.Accepted;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CreateRequest;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.Error;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.global.client.ai.AiProperties;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * API 명세 2.6 AI 작업. 요청을 ai_job 에 PENDING 으로 저장하고 바로 202 를 준 뒤, 전용 스레드에서 실행한다.
 * <p>
 * 트랜잭션을 두지 않는다. INSERT 가 바로 커밋돼야 다른 스레드(실행기)와 조회 요청이 그 행을 본다.
 */
@Service
public class AiJobService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	static final int MAX_KEY_LENGTH = 200;

	private final AiJobMapper aiJobMapper;
	private final AnalysisService analysisService;
	private final AiJobRunner runner;
	private final TaskExecutor executor;
	private final AiProperties properties;
	private final ObjectMapper objectMapper;

	public AiJobService(AiJobMapper aiJobMapper, AnalysisService analysisService, AiJobRunner runner,
			@Qualifier("aiJobExecutor") TaskExecutor executor, AiProperties properties, ObjectMapper objectMapper) {
		this.aiJobMapper = aiJobMapper;
		this.analysisService = analysisService;
		this.runner = runner;
		this.executor = executor;
		this.properties = properties;
		this.objectMapper = objectMapper;
	}

	public Accepted create(long userId, CreateRequest request, String idempotencyKey) {
		if (!"BRIEFING".equals(request.feature())) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_FEATURE",
					"지금은 BRIEFING 만 요청할 수 있어요.");
		}
		if (request.snapshotId() == null) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "SNAPSHOT_REQUIRED", "브리핑할 분석(snapshotId)을 골라 주세요.");
		}
		if (idempotencyKey != null && (idempotencyKey.isBlank() || idempotencyKey.length() > MAX_KEY_LENGTH)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_IDEMPOTENCY_KEY",
					"Idempotency-Key 는 1~200자여야 해요.");
		}
		// 키는 DB 전체에서 유일하므로 사용자 id 를 앞에 붙여 다른 사람의 키와 섞이지 않게 한다.
		String storedKey = userId + ":" + (idempotencyKey == null ? "server-" + UUID.randomUUID() : idempotencyKey);
		JobRow existing = aiJobMapper.findJobByKey(storedKey).orElse(null);
		if (existing != null) {
			return replay(existing, request);
		}

		AnalysisResponse analysis = analysisService.getAnalysis(userId, request.snapshotId()); // 없거나 남의 것이면 404
		if ("INVALIDATED".equals(analysis.status())) {
			throw new ApiException(HttpStatus.CONFLICT, "ANALYSIS_INVALIDATED",
					"근거 기록이 지워진 분석이에요. 분석을 다시 실행한 뒤 브리핑을 요청해 주세요.");
		}
		long today = aiJobMapper.countJobsSince(userId, LocalDate.now(SEOUL).atStartOfDay());
		if (today >= properties.dailyLimit()) {
			throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "AI_RATE_LIMITED",
					"오늘 AI 요청 한도(" + properties.dailyLimit() + "회)를 다 썼어요. 점수와 근거는 계속 볼 수 있어요.");
		}

		JobInsert insert = new JobInsert(userId, request.snapshotId(), request.feature(), storedKey,
				BriefingPrompt.VERSION, properties.model());
		try {
			aiJobMapper.insertJob(insert);
		} catch (DuplicateKeyException e) { // 같은 키 요청이 동시에 들어옴
			return replay(aiJobMapper.findJobByKey(storedKey).orElseThrow(), request);
		}
		submit(insert.getId());
		return new Accepted(insert.getId(), currentStatus(insert.getId()));
	}

	public JobResponse get(long userId, long id) {
		JobRow job = findOwned(userId, id);
		JsonNode result = null;
		Error error = null;
		if ("SUCCEEDED".equals(job.status())) {
			result = aiJobMapper.findResultBody(id).map(b -> readBody(objectMapper, b)).orElse(null);
		} else if ("FAILED".equals(job.status())) {
			String code = aiJobMapper.findLastError(id).map(e -> e.split(":", 2)[0]).orElse("AI_JOB_FAILED");
			error = new Error(code, AiJobRunner.ERROR_MESSAGES.getOrDefault(code, "AI 작업이 실패했어요."));
		}
		return new JobResponse(job.id(), job.feature(), job.status(), result, error);
	}

	/** FAILED 작업만 다시 실행한다. 일일 한도는 새 작업에만 센다. */
	public Accepted retry(long userId, long id) {
		findOwned(userId, id);
		if (aiJobMapper.changeStatus(id, "FAILED", "PENDING") == 0) {
			throw new ApiException(HttpStatus.CONFLICT, "AI_JOB_NOT_RETRYABLE", "실패한 작업만 다시 시도할 수 있어요.");
		}
		submit(id);
		return new Accepted(id, currentStatus(id));
	}

	private Accepted replay(JobRow existing, CreateRequest request) {
		if (!existing.feature().equals(request.feature())
				|| !Objects.equals(existing.snapshotId(), request.snapshotId())) {
			throw new ApiException(HttpStatus.CONFLICT, "IDEMPOTENCY_KEY_REUSED", "같은 요청 키를 다른 요청에 쓸 수 없어요.");
		}
		return new Accepted(existing.id(), existing.status());
	}

	private void submit(long jobId) {
		try {
			executor.execute(() -> runner.run(jobId));
		} catch (TaskRejectedException e) {
			aiJobMapper.changeStatus(jobId, "PENDING", "RUNNING");
			aiJobMapper.insertCallLog(jobId, null, null, "AI_BUSY");
			aiJobMapper.changeStatus(jobId, "RUNNING", "FAILED");
		}
	}

	private String currentStatus(long jobId) {
		return aiJobMapper.findJob(jobId).map(JobRow::status).orElse("PENDING");
	}

	private JobRow findOwned(long userId, long id) {
		return aiJobMapper.findJob(id).filter(j -> j.ownerId() == userId)
				.orElseThrow(() -> ApiException.notFound("AI_JOB_NOT_FOUND", "AI 작업을 찾을 수 없어요."));
	}

	/** JSON 칸을 읽는다. H2 는 문자열을 넣으면 JSON 문자열로 저장해서, 문자열이면 한 번 더 푼다. */
	static JsonNode readBody(ObjectMapper objectMapper, String raw) {
		JsonNode node = objectMapper.readTree(raw);
		return node.isString() ? objectMapper.readTree(node.asString()) : node;
	}

}
