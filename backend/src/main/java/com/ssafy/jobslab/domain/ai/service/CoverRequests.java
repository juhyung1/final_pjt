package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverAnswer;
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
	public static final int MAX_EXPERIENCE_IDS = 50;
	public static final int MAX_ANSWER_CHARS = 500;
	/** 보완 질문은 첨삭이 만든 문장이라 첨삭 결과의 문장 상한(…를 붙인 길이)까지 받는다. */
	public static final int MAX_FOLLOW_UP_CHARS = CoverReviewValidator.MAX_TEXT + 1;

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

	/** 다시 쓰기(COVER_REWRITE): 첨삭과 같은 검사에 더해, 문항마다 보완 답변이 하나 이상 있어야 한다. */
	public static List<CoverQuestion> normalizeRewrite(List<CoverQuestion> questions) {
		List<CoverQuestion> checked = normalize(true, questions);
		List<CoverQuestion> out = new ArrayList<>();
		for (int i = 0; i < checked.size(); i++) {
			CoverQuestion q = checked.get(i);
			out.add(new CoverQuestion(q.question(), q.limit(), q.text(), normalizeAnswers(questions.get(i).answers())));
		}
		return out;
	}

	private static List<CoverAnswer> normalizeAnswers(List<CoverAnswer> answers) {
		if (answers == null || answers.isEmpty()) {
			throw bad("COVER_ANSWERS_INVALID", "보완 질문에 하나 이상 답해 주세요.");
		}
		Map<CoverGuide.Check, CoverAnswer> out = new LinkedHashMap<>();
		for (CoverAnswer a : answers) {
			CoverGuide.Check key = a == null ? null : CoverGuide.find(CoverGuide.Check.class, a.key());
			String question = a == null || a.question() == null ? "" : a.question().strip();
			String answer = a == null || a.answer() == null ? "" : a.answer().strip();
			if (key == null || question.isEmpty() || CoverChecks.charCount(question) > MAX_FOLLOW_UP_CHARS) {
				throw bad("COVER_ANSWERS_INVALID", "보완 질문이 올바르지 않아요. 첨삭을 다시 받아 주세요.");
			}
			if (answer.isEmpty() || CoverChecks.charCount(answer) > MAX_ANSWER_CHARS) {
				throw bad("COVER_ANSWERS_INVALID", "보완 답변은 1~" + MAX_ANSWER_CHARS + "자로 입력해 주세요.");
			}
			if (out.putIfAbsent(key, new CoverAnswer(key.name(), question, answer)) != null) {
				throw bad("COVER_ANSWERS_INVALID", "같은 보완 질문에 답이 두 개 있어요.");
			}
		}
		return List.copyOf(out.values());
	}

	/**
	 * 화면에서 고른 경험 id 를 검사하고 정렬·중복 제거한 새 목록을 돌려준다. null(안 보냄)이면 null 그대로 두어 최근 경험을 쓴다.
	 * null 원소·0 이하 id 가 있거나 {@value #MAX_EXPERIENCE_IDS}개를 넘으면 400 COVER_EXPERIENCES_INVALID. 중복은 하나로 합친다.
	 */
	public static List<Long> normalizeExperienceIds(List<Long> experienceIds) {
		if (experienceIds == null) {
			return null;
		}
		if (experienceIds.size() > MAX_EXPERIENCE_IDS || experienceIds.stream().anyMatch(id -> id == null || id <= 0)) {
			throw bad("COVER_EXPERIENCES_INVALID", "사용할 경험 목록이 올바르지 않아요.");
		}
		return experienceIds.stream().distinct().sorted().toList();
	}

	/** 같은 문항·글자 수·글이면 같은 값. 같은 키로 다른 요청을 보내는 것을 가려내는 데 쓴다. */
	public static String hash(ObjectMapper objectMapper, List<CoverQuestion> questions) {
		return hash(objectMapper, questions, null);
	}

	/**
	 * 고른 경험까지 포함한 값. experienceIds 가 null 이면 문항만 해시해서 예전 작업의 값과 같다.
	 * 목록은 normalizeExperienceIds 를 거친(정렬·중복 제거) 것이어야 순서와 상관없이 같은 값이 된다.
	 */
	public static String hash(ObjectMapper objectMapper, List<CoverQuestion> questions, List<Long> experienceIds) {
		if (experienceIds == null) {
			return AiJobRunner.sha256(objectMapper.writeValueAsString(questions));
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("questions", questions);
		body.put("experienceIds", experienceIds);
		return AiJobRunner.sha256(objectMapper.writeValueAsString(body));
	}

	/** ai_result 에 둘 작업 입력. experienceIds 는 null 이 아닐 때만 넣는다. */
	public static String payload(ObjectMapper objectMapper, List<CoverQuestion> questions, List<Long> experienceIds) {
		Map<String, Object> input = new LinkedHashMap<>();
		input.put("requestHash", hash(objectMapper, questions, experienceIds));
		input.put("questions", questions);
		if (experienceIds != null) {
			input.put("experienceIds", experienceIds);
		}
		return objectMapper.writeValueAsString(Map.of("input", input));
	}

	/** 읽어 온 작업 입력. experienceIds 가 null 이면 최근 경험을 쓴다(칸이 없던 이전 입력도 null). */
	public record Input(List<CoverQuestion> questions, List<Long> experienceIds) {
	}

	/** 작업 입력을 읽는다. 입력이 없으면(이미 결과로 덮였거나 지워짐) null. */
	public static Input readInput(ObjectMapper objectMapper, String body) {
		JsonNode input = AiJobService.readBody(objectMapper, body).get("input");
		if (input == null || !input.has("questions")) {
			return null;
		}
		List<CoverQuestion> questions = new ArrayList<>();
		for (JsonNode q : input.get("questions")) {
			questions.add(new CoverQuestion(q.get("question").asString(), q.get("limit").asInt(),
					q.hasNonNull("text") ? q.get("text").asString() : null, readAnswers(q.get("answers"))));
		}
		List<Long> experienceIds = null;
		if (input.hasNonNull("experienceIds")) {
			experienceIds = new ArrayList<>();
			for (JsonNode id : input.get("experienceIds")) {
				experienceIds.add(id.asLong());
			}
		}
		return new Input(questions, experienceIds);
	}

	private static List<CoverAnswer> readAnswers(JsonNode nodes) {
		if (nodes == null || !nodes.isArray()) {
			return null;
		}
		List<CoverAnswer> out = new ArrayList<>();
		for (JsonNode a : nodes) {
			out.add(new CoverAnswer(a.get("key").asString(), a.get("question").asString(), a.get("answer").asString()));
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
