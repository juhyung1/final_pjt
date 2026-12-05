package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * B1 경험→역량 추천 응답 검사 (skill-tag-v1).
 * <p>
 * 모델은 고르기만 하고 서버가 걸러 낸다: 후보에 없는 역량 id(지어낸 것), 이미 나온 역량, level 이 1·2 가 아닌 항목은 버리고,
 * 최대 3개까지만 남긴다. reason 은 앞뒤 공백을 지우고 200자에서 자른다. 하나도 남지 않으면 실패(NO_VALID_SUGGESTION)라서
 * 실행기가 한 번 다시 부르고, 또 실패하면 AI_INVALID_OUTPUT 이다. 저장하는 body 의 역량 이름은 모델 값이 아니라 입력에서 채운다.
 */
public final class SkillTagValidator {

	static final int MAX_REASON = 200;

	private SkillTagValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, SkillTagPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return ValidationResult.fail("INVALID_JSON");
		}
		JsonNode nodes = root.get("suggestions");
		if (nodes == null || !nodes.isArray()) {
			return ValidationResult.fail("INVALID_SUGGESTIONS");
		}

		List<Map<String, Object>> suggestions = new ArrayList<>();
		Set<Long> seen = new HashSet<>();
		for (JsonNode n : nodes) {
			if (suggestions.size() == SkillTagPrompt.MAX_SUGGESTIONS) {
				break;
			}
			JsonNode idNode = n.get("competencyId");
			JsonNode levelNode = n.get("level");
			// 정수 노드만 받는다. 1.9·2.7 같은 소수나 1.0 처럼 실수로 쓴 값은 asLong()·asInt() 가 소수를 버려 다른 역량·level 로 바뀌므로 버린다
			if (idNode == null || !idNode.isIntegralNumber() || !idNode.canConvertToLong() || levelNode == null
					|| !levelNode.isIntegralNumber() || !levelNode.canConvertToInt()) {
				continue;
			}
			long competencyId = idNode.asLong();
			int level = levelNode.asInt();
			if (!input.competencies().containsKey(competencyId) || level < 1 || level > 2 || !seen.add(competencyId)) {
				continue; // 후보에 없는 역량·허용되지 않은 level·중복은 버린다
			}
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("competencyId", competencyId);
			item.put("competencyName", input.competencies().get(competencyId));
			item.put("level", level);
			item.put("reason", reason(n.get("reason")));
			suggestions.add(item);
		}
		if (suggestions.isEmpty()) {
			return ValidationResult.fail("NO_VALID_SUGGESTION");
		}

		Map<String, Object> body = new LinkedHashMap<>();
		body.put("suggestions", suggestions);
		body.put("promptVersion", SkillTagPrompt.VERSION);
		return new ValidationResult(body, null);
	}

	private static String reason(JsonNode node) {
		if (node == null || !node.isString()) {
			return null;
		}
		String s = node.asString().strip();
		if (s.isEmpty()) {
			return null;
		}
		return s.length() <= MAX_REASON ? s : s.substring(0, MAX_REASON);
	}
}
