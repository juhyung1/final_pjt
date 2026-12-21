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
 * 운영자 공고 요약 일괄 생성 (WT-07). 본문이 있고 요약이 아직 없는 공고를 id 큰(최신) 순서로 limit 개 골라 한 건씩 3줄 요약을 만든다.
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
				"SELECT id, body FROM job_posting WHERE body IS NOT NULL AND TRIM(body) <> '' AND ai_summary IS NULL ORDER BY id DESC LIMIT ?",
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
				return false;
			}
			// 그 사이 다른 요청이 먼저 채웠으면 덮어쓰지 않는다(0 행이어도 실패로 세지 않는다).
			db.update("UPDATE job_posting SET ai_summary = ?, ai_summary_at = ? WHERE id = ? AND ai_summary IS NULL",
					result.body().get("summary"), LocalDateTime.now(clock), target.id());
			return true;
		} catch (AiClientException e) {
			log.warn("공고 요약 모델 호출 실패 postingId={} code={}", target.id(), e.getCode());
			return false;
		} catch (RuntimeException e) {
			log.warn("공고 요약 처리 실패 postingId={} error={}", target.id(), e.getClass().getSimpleName());
			return false;
		}
	}
}
