package com.ssafy.jobslab.domain.ai.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;
import com.ssafy.jobslab.global.client.ai.AiClientException;
import com.ssafy.jobslab.global.client.ai.AiProperties;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.node.ObjectNode;

/**
 * AI 작업 하나를 실행한다: PENDING → RUNNING → SUCCEEDED·FAILED.
 * <p>
 * 근거 검증에 실패하면 한 번만 다시 부르고, 또 실패하면 FAILED(AI_INVALID_OUTPUT)다.
 * 호출마다 ai_call_log 에 토큰·지연·실패 코드만 남기고 프롬프트·응답 원문은 남기지 않는다.
 * 실패 코드는 마지막 호출 기록의 validation_error 에 "코드:세부" 로 적고, 조회 API 가 앞부분을 error.code 로 쓴다.
 */
@Component
public class AiJobRunner {

	static final int MAX_ATTEMPTS = 2;

	private static final Logger log = LoggerFactory.getLogger(AiJobRunner.class);

	private final AiJobMapper aiJobMapper;
	private final BriefingPrompt briefingPrompt;
	private final AiChatClient aiChatClient;
	private final AiProperties properties;
	private final ObjectMapper objectMapper;

	public AiJobRunner(AiJobMapper aiJobMapper, BriefingPrompt briefingPrompt, AiChatClient aiChatClient,
			AiProperties properties, ObjectMapper objectMapper) {
		this.aiJobMapper = aiJobMapper;
		this.briefingPrompt = briefingPrompt;
		this.aiChatClient = aiChatClient;
		this.properties = properties;
		this.objectMapper = objectMapper;
	}

	public void run(long jobId) {
		Optional<JobRow> found = aiJobMapper.findJob(jobId);
		if (found.isEmpty() || aiJobMapper.changeStatus(jobId, "PENDING", "RUNNING") == 0) {
			return; // 이미 다른 스레드가 잡았다
		}
		JobRow job = found.get();
		try {
			runBriefing(job);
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
		String inputHash = sha256(BriefingPrompt.VERSION + "\n" + properties.model() + "\n" + input.inputJson());
		aiJobMapper.updateInput(job.id(), inputHash, BriefingPrompt.VERSION, properties.model());

		Optional<String> cached = aiJobMapper.findCachedBody(job.ownerId(), job.feature(), inputHash, job.id());
		if (cached.isPresent()) {
			ObjectNode body = (ObjectNode) AiJobService.readBody(objectMapper, cached.get());
			body.put("analysisId", input.analysisId());
			succeed(job.id(), objectMapper.writeValueAsString(body));
			log.info("ai_job={} feature={} cache=hit", job.id(), job.feature());
			return;
		}

		String userPrompt = input.userPrompt();
		String lastError = null;
		for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
			long start = System.nanoTime();
			AiCompletion completion;
			try {
				completion = aiChatClient.complete(BriefingPrompt.SYSTEM, userPrompt);
			} catch (AiClientException e) {
				fail(job.id(), null, elapsedMs(start), e.getCode());
				log.info("ai_job={} feature={} attempt={} latencyMs={} ok=false error={}", job.id(), job.feature(),
						attempt, elapsedMs(start), e.getCode());
				return;
			}
			int latency = elapsedMs(start);
			BriefingValidator.Result result = BriefingValidator.validate(objectMapper, completion.content(), input);
			log.info("ai_job={} feature={} attempt={} latencyMs={} tokens={} ok={}", job.id(), job.feature(), attempt,
					latency, completion.totalTokens(), result.ok());
			if (result.ok()) {
				aiJobMapper.insertCallLog(job.id(), completion.totalTokens(), latency, null);
				succeed(job.id(), objectMapper.writeValueAsString(result.body()));
				return;
			}
			lastError = result.error();
			if (attempt < MAX_ATTEMPTS) {
				aiJobMapper.insertCallLog(job.id(), completion.totalTokens(), latency, "AI_INVALID_OUTPUT:" + lastError);
				// 무엇이 틀렸는지만 알려 주고 같은 데이터로 다시 쓰게 한다.
				userPrompt = input.userPrompt() + "\n\n이전 응답이 규칙을 어겼다(" + lastError
						+ "). evidenceIds 에는 <data> 안의 id 만 쓰고, 출력 모양을 지켜 다시 써라.";
			} else {
				fail(job.id(), completion.totalTokens(), latency, "AI_INVALID_OUTPUT:" + lastError);
			}
		}
	}

	private void succeed(long jobId, String body) {
		aiJobMapper.insertResult(jobId, body, true);
		aiJobMapper.changeStatus(jobId, "RUNNING", "SUCCEEDED");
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
