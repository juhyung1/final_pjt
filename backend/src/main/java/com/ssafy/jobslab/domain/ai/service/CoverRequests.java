package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * S-35 자소서 요청(문항·글자 수 한도·첨삭할 글)의 서버 검증과 작업 입력 저장 모양.
 * <p>
 * 작업 입력은 ai_job 에 칸이 없어서 실행 전까지 ai_result 에 validated=false 로 둔다({"input": {...}}).
 * 성공하면 같은 행을 결과로 덮어쓰고, 실패한 작업은 다시 시도하려고 남는다.
 */
public final class CoverRequests {

	public static final int MAX_QUESTIONS = 3;
	public static final int MAX_QUESTION_CHARS = 200;
	public static final int MIN_LIMIT = 100;
	public static final int MAX_LIMIT = 2000;
	public static final int MAX_TEXT_CHARS = 3000;

	private CoverRequests() {
	}

	/** 문항 목록을 검사하고 앞뒤 공백을 뗀 새 목록을 돌려준다. 초안은 text 를 버리고, 첨삭은 text 가 꼭 있어야 한다. */
	public static List<CoverQuestion> normalize(boolean review, List<CoverQuestion> questions) {
		if (questions == null || questions.isEmpty() || questions.size() > MAX_QUESTIONS) {
			throw bad("COVER_QUESTIONS_INVALID", "문항은 1~" + MAX_QUESTIONS + "개를 입력해 주세요.");
		}
		List<CoverQuestion> out = new ArrayList<>();
		for (CoverQuestion q : questions) {
			String question = q == null || q.question() == null ? "" : q.question().strip();
			if (question.isEmpty() || CoverChecks.charCount(question) > MAX_QUESTION_CHARS) {
				throw bad("COVER_QUESTIONS_INVALID", "문항은 1~" + MAX_QUESTION_CHARS + "자로 입력해 주세요.");
			}
			Integer limit = q.limit();
			if (limit == null || limit < MIN_LIMIT || limit > MAX_LIMIT) {
				throw bad("COVER_LIMIT_INVALID", "글자 수 제한은 " + MIN_LIMIT + "~" + MAX_LIMIT + "자로 입력해 주세요.");
			}
			String text = null;
			if (review) {
				text = q.text() == null ? "" : q.text().strip();
				if (text.isEmpty() || CoverChecks.charCount(text) > MAX_TEXT_CHARS) {
					throw bad("COVER_TEXT_INVALID", "첨삭할 글은 문항마다 1~" + MAX_TEXT_CHARS + "자로 입력해 주세요.");
				}
			}
			out.add(new CoverQuestion(question, limit, text));
		}
		return out;
	}

	/** 같은 문항·글자 수·글이면 같은 값. 같은 키로 다른 요청을 보내는 것을 가려내는 데 쓴다. */
	public static String hash(ObjectMapper objectMapper, List<CoverQuestion> questions) {
		return AiJobRunner.sha256(objectMapper.writeValueAsString(questions));
	}

	/** ai_result 에 둘 작업 입력. */
	public static String payload(ObjectMapper objectMapper, List<CoverQuestion> questions) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("requestHash", hash(objectMapper, questions));
		input.put("questions", questions);
		return objectMapper.writeValueAsString(Map.of("input", input));
	}

	/** 작업 입력을 읽는다. 입력이 없으면(이미 결과로 덮였거나 지워짐) null. */
	public static List<CoverQuestion> readQuestions(ObjectMapper objectMapper, String body) {
		JsonNode input = AiJobService.readBody(objectMapper, body).get("input");
		if (input == null || !input.has("questions")) {
			return null;
		}
		List<CoverQuestion> out = new ArrayList<>();
		for (JsonNode q : input.get("questions")) {
			out.add(new CoverQuestion(q.get("question").asString(), q.get("limit").asInt(),
					q.hasNonNull("text") ? q.get("text").asString() : null));
		}
		return out;
	}

	/** 저장된 입력이나 결과에 적힌 요청 해시. 없으면 null. */
	public static String readRequestHash(ObjectMapper objectMapper, String body) {
		JsonNode root = AiJobService.readBody(objectMapper, body);
		JsonNode hash = root.has("input") ? root.get("input").get("requestHash") : root.get("requestHash");
		return hash == null || hash.isNull() ? null : hash.asString();
	}

	private static ApiException bad(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

}
