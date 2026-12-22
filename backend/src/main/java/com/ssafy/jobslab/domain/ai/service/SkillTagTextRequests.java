package com.ssafy.jobslab.domain.ai.service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 저장 전 글로 받는 역량 추천(SKILL_TAG + experienceText)의 서버 검증과 작업 입력 저장 모양.
 * 입력은 ai_job 에 칸이 없어서 실행 전까지 ai_result 에 validated=false 로 둔다({"input": {type, text}}). 자소서 요청과 같은 방식이다.
 */
public final class SkillTagTextRequests {

	public static final int MAX_TEXT_CHARS = 3000;
	/** 결과 body 에 붙이는 표시. 경험 id 가 없는 SKILL_TAG 작업이 "저장 전 글" 작업임을 알려 준다. */
	public static final String SOURCE_TEXT = "TEXT";
	private static final String DEFAULT_TYPE = "OTHER";
	// ExperienceService.TYPES 와 같은 값. 모델 입력에 들어가므로 정해진 값만 받는다.
	private static final Set<String> TYPES = Set.of("CLASS", "ASSIGNMENT", "PROJECT", "SELF", "INTERN", "ACTIVITY",
			"CONTEST", "CERT", "PARTTIME", "OTHER");

	private SkillTagTextRequests() {
	}

	public record Input(String type, String text) {
	}

	public static Input normalize(String type, String text) {
		String stripped = text == null ? "" : text.strip();
		if (stripped.isEmpty()) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "EXPERIENCE_TEXT_REQUIRED", "추천받을 경험 내용(experienceText)을 입력해 주세요.");
		}
		if (stripped.length() > MAX_TEXT_CHARS) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "EXPERIENCE_TEXT_TOO_LONG",
					"경험 내용은 " + MAX_TEXT_CHARS + "자까지 보낼 수 있어요.");
		}
		String normalizedType = type == null || type.isBlank() ? DEFAULT_TYPE : type.strip();
		if (!TYPES.contains(normalizedType)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "경험 종류를 확인해 주세요.");
		}
		return new Input(normalizedType, stripped);
	}

	public static String payload(ObjectMapper objectMapper, Input input) {
		Map<String, Object> in = new LinkedHashMap<>();
		in.put("type", input.type());
		in.put("text", input.text());
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("input", in);
		body.put("requestHash", hash(input));
		return objectMapper.writeValueAsString(body);
	}

	/** 같은 키로 다시 온 요청이 같은 글인지 비교하는 값. 성공하면 입력이 결과로 덮여서 이 값을 결과에 남긴다. */
	public static String hash(Input input) {
		try {
			byte[] digest = java.security.MessageDigest.getInstance("SHA-256")
					.digest((input.type() + "\n" + input.text()).getBytes(java.nio.charset.StandardCharsets.UTF_8));
			return java.util.HexFormat.of().formatHex(digest);
		} catch (java.security.NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/** 저장한 입력을 읽는다. 없거나 모양이 다르면 null. */
	public static Input readInput(ObjectMapper objectMapper, String body) {
		try {
			JsonNode in = AiJobService.readBody(objectMapper, body).get("input");
			if (in == null || !in.hasNonNull("text")) {
				return null;
			}
			return new Input(in.hasNonNull("type") ? in.get("type").asString() : DEFAULT_TYPE, in.get("text").asString());
		} catch (RuntimeException e) {
			return null;
		}
	}
}
