package com.ssafy.jobslab.domain.ai.service;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiClientException;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;

/**
 * 운영자 공고 요약 일괄 생성 (WT-07). 본문이 있고 요약이 아직 없는 공고를 (실패 이력이 없는 것 먼저, 그다음 id 큰(최신) 순서로) limit 개 골라 한 건씩 3줄 요약을 만든다.
 * 회원의 하루 AI 한도(ai_job)를 쓰지 않고 작업 큐도 거치지 않는다: 운영자 요청 안에서 차례로 부르고 건별 결과만 센다.
 * 한 건이 실패(모델 오류·검사 실패)해도 다음 건으로 넘어간다. AI 호출 동안 DB 트랜잭션을 잡지 않으려고 건마다 따로 저장한다.
 */
@Service
public class PostingSummaryService {

	public static final int DEFAULT_LIMIT = 20;
	public static final int MAX_LIMIT = 50;
	private static final Logger log = LoggerFactory.getLogger(PostingSummaryService.class);
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	public record Result(int requested, int generated, int failed) {
	}

	private record Target(long id, String body) {
	}

	private final JdbcTemplate db;
	private final AiChatClient aiChatClient;
	private final ObjectMapper objectMapper;
	private final Clock clock = Clock.system(SEOUL);

	public PostingSummaryService(JdbcTemplate db, AiChatClient aiChatClient, ObjectMapper objectMapper) {
		this.db = db;
		this.aiChatClient = aiChatClient;
		this.objectMapper = objectMapper;
	}

	public Result generate(int limit) {
		if (limit < 1 || limit > MAX_LIMIT) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_LIMIT", "한 번에 1~" + MAX_LIMIT + "개까지 만들 수 있어요.");
		}
		List<Target> targets = db.query(
				"SELECT id, body FROM job_posting WHERE body IS NOT NULL AND TRIM(body) <> '' AND ai_summary IS NULL "
						+ "ORDER BY CASE WHEN ai_summary_failed_at IS NULL THEN 0 ELSE 1 END, ai_summary_failed_at, id DESC LIMIT ?",
				(rs, n) -> new Target(rs.getLong(1), rs.getString(2)), limit);
		int generated = 0;
		int failed = 0;
		for (Target target : targets) {
			if (summarize(target)) {
				generated++;
			} else {
				failed++;
			}
		}
		return new Result(targets.size(), generated, failed);
	}

	private boolean summarize(Target target) {
		try {
			var completion = aiChatClient.complete(PostingSummaryPrompt.SYSTEM, PostingSummaryPrompt.userPrompt(target.body()));
			ValidationResult result = PostingSummaryPrompt.validate(objectMapper, completion.content(), target.body());
			if (!result.ok()) {
				log.warn("공고 요약 검사 실패 postingId={} reason={}", target.id(), result.error());
				markFailed(target);
				return false;
			}
			// 읽을 때의 본문 그대로이고 아직 요약이 없을 때만 저장한다. 그 사이 운영자가 본문을 고쳤으면(요약은 NULL 로 지워진다)
			// 옛 본문의 요약을 붙이지 않고, 그 공고는 요약 없음으로 남아 다음 일괄 생성 대상이 된다. 다른 요청이 먼저 채운 경우도 덮어쓰지 않는다.
			int saved = db.update("UPDATE job_posting SET ai_summary = ?, ai_summary_at = ?, ai_summary_failed_at = NULL WHERE id = ? AND ai_summary IS NULL AND body = ?",
					result.body().get("summary"), LocalDateTime.now(clock), target.id(), target.body());
			if (saved == 0) log.info("공고 요약 저장 건너뜀(본문이 바뀌었거나 이미 채워짐) postingId={}", target.id());
			return saved > 0;
		} catch (AiClientException e) {
			log.warn("공고 요약 모델 호출 실패 postingId={} code={}", target.id(), e.getCode());
			markFailed(target);
			return false;
		} catch (RuntimeException e) {
			log.warn("공고 요약 처리 실패 postingId={} error={}", target.id(), e.getClass().getSimpleName());
			markFailed(target);
			return false;
		}
	}

	/** 실패 시각을 남겨 다음 일괄 생성이 이 공고를 뒤로 미루게 한다(본문이 읽을 때 그대로일 때만). 기록 실패는 무시한다. */
	private void markFailed(Target target) {
		try {
			db.update("UPDATE job_posting SET ai_summary_failed_at = ? WHERE id = ? AND ai_summary IS NULL AND body = ?",
					LocalDateTime.now(clock), target.id(), target.body());
		} catch (RuntimeException e) {
			log.warn("공고 요약 실패 기록 실패 postingId={}", target.id());
		}
	}
}
