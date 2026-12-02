package com.ssafy.jobslab.domain.ai.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ProposalInsert;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;
import com.ssafy.jobslab.global.client.ai.AiClientException;
import com.ssafy.jobslab.global.client.ai.AiProperties;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * AI 작업 하나를 실행한다: PENDING → RUNNING → SUCCEEDED·FAILED.
 * <p>
 * 근거 검증에 실패하면 한 번만 다시 부르고, 또 실패하면 FAILED(AI_INVALID_OUTPUT)다.
 * 호출마다 ai_call_log 에 토큰·지연·실패 코드만 남기고 프롬프트·응답 원문은 남기지 않는다.
 * 기능(BRIEFING·EXPERIMENT)마다 프롬프트와 검사기만 다르고 호출·재시도·캐시·저장은 같다.
 * 실패 코드는 마지막 호출 기록의 validation_error 에 "코드:세부" 로 적고, 조회 API 가 앞부분을 error.code 로 쓴다.
 */
@Component
public class AiJobRunner {

	static final int MAX_ATTEMPTS = 2;

	private static final Logger log = LoggerFactory.getLogger(AiJobRunner.class);

	private final AiJobMapper aiJobMapper;
	private final BriefingPrompt briefingPrompt;
	private final ExperimentPrompt experimentPrompt;
	private final AiChatClient aiChatClient;
	private final AiProperties properties;
	private final ObjectMapper objectMapper;
	private final TransactionTemplate transaction;

	public AiJobRunner(AiJobMapper aiJobMapper, BriefingPrompt briefingPrompt, ExperimentPrompt experimentPrompt,
			AiChatClient aiChatClient, AiProperties properties, ObjectMapper objectMapper,
			PlatformTransactionManager transactionManager) {
		this.aiJobMapper = aiJobMapper;
		this.briefingPrompt = briefingPrompt;
		this.experimentPrompt = experimentPrompt;
		this.aiChatClient = aiChatClient;
		this.properties = properties;
		this.objectMapper = objectMapper;
		this.transaction = new TransactionTemplate(transactionManager);
	}

	public void run(long jobId) {
		Optional<JobRow> found = aiJobMapper.findJob(jobId);
		if (found.isEmpty() || aiJobMapper.changeStatus(jobId, "PENDING", "RUNNING") == 0) {
			return; // 이미 다른 스레드가 잡았다
		}
		JobRow job = found.get();
		try {
			if ("EXPERIMENT".equals(job.feature())) {
				runExperiment(job);
			} else {
				runBriefing(job);
			}
		} catch (AiClientException e) {
			fail(jobId, null, null, e.getCode());
		} catch (ApiException e) {
			fail(jobId, null, null, e.getCode()); // 분석이 지워졌거나 접근할 수 없음
		} catch (RuntimeException e) {
			log.warn("ai_job={} 실행 오류: {}", jobId, e.getClass().getSimpleName());
			fail(jobId, null, null, "AI_JOB_FAILED");
		}
	}

	private void runBriefing(JobRow job) {
		BriefingPrompt.Input input = briefingPrompt.build(job.ownerId(), job.snapshotId());
		execute(job, new Call(BriefingPrompt.VERSION, BriefingPrompt.SYSTEM, input.analysisId(), input.inputJson(),
				input.userPrompt(), content -> BriefingValidator.validate(objectMapper, content, input)));
	}

	private void runExperiment(JobRow job) {
		ExperimentPrompt.Input input = experimentPrompt.build(job.ownerId(), job.snapshotId(), job.jobRoleId());
		execute(job, new Call(ExperimentPrompt.VERSION, ExperimentPrompt.SYSTEM, input.analysisId(),
				input.jobRoleId() + "\n" + input.inputJson(), input.userPrompt(),
				content -> ExperimentValidator.validate(objectMapper, content, input)));
	}

	/** 기능마다 다른 부분: 프롬프트 버전·시스템 프롬프트·입력·검사기. hashSource 는 같은 입력 캐시의 키가 된다. */
	private record Call(String version, String system, long analysisId, String hashSource, String userPrompt,
			Function<String, ValidationResult> validator) {
	}

	private void execute(JobRow job, Call call) {
		String inputHash = sha256(call.version() + "\n" + properties.model() + "\n" + call.hashSource());
		aiJobMapper.updateInput(job.id(), inputHash, call.version(), properties.model());

		Optional<String> cached = aiJobMapper.findCachedBody(job.ownerId(), job.feature(), inputHash, job.id());
		if (cached.isPresent()) {
			ObjectNode body = (ObjectNode) AiJobService.readBody(objectMapper, cached.get());
			body.put("analysisId", call.analysisId());
			succeed(job, objectMapper.writeValueAsString(body));
			log.info("ai_job={} feature={} cache=hit", job.id(), job.feature());
			return;
		}

		String userPrompt = call.userPrompt();
		String lastError = null;
		for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
			long start = System.nanoTime();
			AiCompletion completion;
			try {
				completion = aiChatClient.complete(call.system(), userPrompt);
			} catch (AiClientException e) {
				fail(job.id(), null, elapsedMs(start), e.getCode());
				log.info("ai_job={} feature={} attempt={} latencyMs={} ok=false error={}", job.id(), job.feature(),
						attempt, elapsedMs(start), e.getCode());
				return;
			}
			int latency = elapsedMs(start);
			ValidationResult result = call.validator().apply(completion.content());
			log.info("ai_job={} feature={} attempt={} latencyMs={} tokens={} ok={}", job.id(), job.feature(), attempt,
					latency, completion.totalTokens(), result.ok());
			if (result.ok()) {
				aiJobMapper.insertCallLog(job.id(), completion.totalTokens(), latency, null);
				succeed(job, objectMapper.writeValueAsString(result.body()));
				return;
			}
			lastError = result.error();
			if (attempt < MAX_ATTEMPTS) {
				aiJobMapper.insertCallLog(job.id(), completion.totalTokens(), latency, "AI_INVALID_OUTPUT:" + lastError);
				// 무엇이 틀렸는지만 알려 주고 같은 데이터로 다시 쓰게 한다.
				userPrompt = call.userPrompt() + "\n\n이전 응답이 규칙을 어겼다(" + lastError
						+ "). 근거 id 는 <data> 안의 id 만 쓰고, 출력 모양과 규칙을 지켜 다시 써라.";
			} else {
				fail(job.id(), completion.totalTokens(), latency, "AI_INVALID_OUTPUT:" + lastError);
			}
		}
	}

	/** 결과와 (실험 제안이면) 제안 행을 한 트랜잭션으로 저장한 뒤 SUCCEEDED 로 바꾼다. */
	private void succeed(JobRow job, String body) {
		transaction.executeWithoutResult(status -> {
			if ("EXPERIMENT".equals(job.feature())) {
				for (JsonNode p : AiJobService.readBody(objectMapper, body).get("proposals")) {
					aiJobMapper.insertProposal(new ProposalInsert(job.id(), job.ownerId(), job.jobRoleId(),
							p.get("task").asString(), p.get("budgetMinutes").asInt(),
							p.get("expectedOutput").asString(), p.get("criterion").asString(),
							p.get("retroQuestion").asString()));
				}
			}
			aiJobMapper.insertResult(job.id(), body, true);
			aiJobMapper.changeStatus(job.id(), "RUNNING", "SUCCEEDED");
		});
	}

	private void fail(long jobId, Integer tokens, Integer latencyMs, String error) {
		aiJobMapper.insertCallLog(jobId, tokens, latencyMs, error);
		aiJobMapper.changeStatus(jobId, "RUNNING", "FAILED");
	}

	private static int elapsedMs(long startNanos) {
		return (int) ((System.nanoTime() - startNanos) / 1_000_000);
	}

	static String sha256(String text) {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** error.code 에 맞는 화면 문구. */
	static final Map<String, String> ERROR_MESSAGES = Map.of(
			"AI_INVALID_OUTPUT", "AI 응답이 근거 확인을 통과하지 못했어요. 다시 시도해 주세요.",
			"AI_UNAVAILABLE", "AI 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
			"AI_NOT_CONFIGURED", "AI 설정이 아직 준비되지 않았어요.",
			"AI_BUSY", "AI 요청이 많아요. 잠시 후 다시 시도해 주세요.",
			"ANALYSIS_NOT_FOUND", "분석 결과를 찾을 수 없어요.",
			"ANALYSIS_INVALIDATED", "근거 기록이 지워져 이 결과를 보여 줄 수 없어요. 분석을 다시 실행해 주세요.");

}
