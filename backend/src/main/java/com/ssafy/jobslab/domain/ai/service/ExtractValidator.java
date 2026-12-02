package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 공고 추출 응답을 검사한다 (05 문서 2.1 서버 검증: 인용 위치를 원문에서 확인).
 * <p>
 * 항목 단위로 거른다: 사전에 없는 역량, 모르는 필수/우대 값, 본문에서 찾을 수 없는 인용은 그 항목만 버리고
 * 버린 수를 droppedCount 로 남긴다. 항목이 있었는데 하나도 남지 않으면 실패(재호출)다.
 * 인용은 글자 그대로 찾고, 없으면 공백(줄바꿈·연속 공백) 차이만 무시하고 다시 찾는다.
 */
public final class ExtractValidator {

	public static final Set<String> TYPES = Set.of("REQUIRED", "PREFERRED", "UNSPECIFIED");
	static final int MAX_ITEMS = 30;
	static final int MAX_QUOTE = 300;
	/** skill.name 칸 크기. */
	static final int MAX_SKILL = 100;

	private ExtractValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, ExtractPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return ValidationResult.fail("INVALID_JSON");
		}
		JsonNode nodes = root.get("requirements");
		if (nodes == null || !nodes.isArray()) {
			return ValidationResult.fail("NO_REQUIREMENTS");
		}
		List<Map<String, Object>> requirements = new ArrayList<>();
		Set<String> seen = new HashSet<>();
		int dropped = 0;
		for (JsonNode r : nodes) {
			if (requirements.size() == MAX_ITEMS) {
				dropped++;
				continue;
			}
			JsonNode competency = r.get("competencyId");
			String type = text(r.get("requirementType"));
			String quote = text(r.get("quote"));
			String skill = text(r.get("skill"));
			if (competency == null || !competency.isIntegralNumber()
					|| !input.competencyIds().contains(competency.asLong()) || type == null
					|| !TYPES.contains(type.toUpperCase(Locale.ROOT)) || quote == null || quote.length() > MAX_QUOTE
					|| skill != null && skill.length() > MAX_SKILL) {
				dropped++;
				continue;
			}
			int[] span = locate(input.body(), quote);
			if (span == null) {
				dropped++;
				continue;
			}
			// 기술 없는 요구는 역량마다 하나만 (저장 때 같은 역량 요구를 한 번만 넣는 규칙과 같다)
			String key = skill != null ? "s:" + skill.toLowerCase(Locale.ROOT) : "c:" + competency.asLong();
			if (!seen.add(key)) {
				dropped++;
				continue;
			}
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("competencyId", competency.asLong());
			item.put("skill", skill);
			item.put("requirementType", type.toUpperCase(Locale.ROOT));
			item.put("quote", input.body().substring(span[0], span[1])); // 원문 그대로의 글
			item.put("quoteStart", span[0]);
			item.put("quoteEnd", span[1]);
			requirements.add(item);
		}
		if (requirements.isEmpty() && dropped > 0) {
			return ValidationResult.fail("NO_VALID_REQUIREMENT");
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("postingId", input.postingId());
		body.put("requirements", requirements);
		body.put("droppedCount", dropped);
		body.put("promptVersion", ExtractPrompt.VERSION);
		return new ValidationResult(body, null);
	}

	/** 인용이 본문의 어디인지 [시작, 끝). 공백 차이만 무시한다. 없으면 null. */
	static int[] locate(String body, String quote) {
		int exact = body.indexOf(quote);
		if (exact >= 0) {
			return new int[] { exact, exact + quote.length() };
		}
		StringBuilder normalized = new StringBuilder();
		List<Integer> origin = new ArrayList<>(); // normalized 의 i 번째 글자가 body 의 몇 번째인지
		boolean space = false;
		for (int i = 0; i < body.length(); i++) {
			char ch = body.charAt(i);
			if (Character.isWhitespace(ch)) {
				if (!space && normalized.length() > 0) {
					normalized.append(' ');
					origin.add(i);
				}
				space = true;
			} else {
				normalized.append(ch);
				origin.add(i);
				space = false;
			}
		}
		String target = quote.strip().replaceAll("\\s+", " ");
		int at = target.isEmpty() ? -1 : normalized.indexOf(target);
		if (at < 0) {
			return null;
		}
		return new int[] { origin.get(at), origin.get(at + target.length() - 1) + 1 };
	}

	private static String text(JsonNode node) {
		if (node == null || !node.isString()) {
			return null;
		}
		String s = node.asString().strip();
		return s.isEmpty() ? null : s;
	}

}
