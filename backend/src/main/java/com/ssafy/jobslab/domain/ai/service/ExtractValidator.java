package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 공고 추출 응답을 검사한다 (05 문서 2.1 서버 검증: 인용 위치를 원문에서 확인).
 * <p>
 * 항목 단위로 거른다: 사전에 없는 역량, 모르는 필수/우대 값, 본문에서 찾을 수 없는 인용은 그 항목만 버리고
 * 버린 수를 droppedCount 로 남긴다. 항목이 있었는데 하나도 남지 않으면 실패(재호출)다.
 * 인용은 글자 그대로 찾고, 없으면 공백(줄바꿈·연속 공백) 차이만 무시하고 다시 찾는다.
 * 그래도 없고 여러 줄이면(모델이 섹션 제목 줄을 붙이는 경우) 한 줄씩 찾는다: 기술이 있으면 그 이름이 든 줄,
 * 없으면 가장 긴 줄(10자 이상).
 * 찾은 인용에 기술 이름이 없으면(기술 목록 위의 소개 줄을 고른 경우) 그 이름이 적힌 본문 줄로 옮긴다:
 * 인용 위치 뒤의 첫 줄, 없으면 본문의 첫 줄. 그런 줄도 없으면 그대로 두고 검수에 맡긴다 (05 문서 2.1).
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
			int[] span = locateQuote(input.body(), quote, skill);
			if (span == null) {
				dropped++;
				continue;
			}
			if (skill != null && !containsName(input.body().substring(span[0], span[1]), skill)) {
				int[] line = lineWithName(input.body(), skill, span[0]);
				if (line != null) {
					span = line;
				}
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

	static int[] locateQuote(String body, String quote, String skill) {
		int[] span = locate(body, quote);
		if (span != null || quote.indexOf('\n') < 0) {
			return span;
		}
		String best = null;
		for (String line : quote.split("\\R")) {
			String l = line.strip();
			if (l.isEmpty() || locate(body, l) == null) {
				continue;
			}
			boolean hasSkill = skill != null && containsName(l, skill);
			if (skill != null ? hasSkill && (best == null || l.length() > best.length())
					: l.length() >= 10 && (best == null || l.length() > best.length())) {
				best = l;
			}
		}
		return best == null ? null : locate(body, best);
	}

	/**
	 * name 이 text 에 기술 이름 하나로 있는지. 대소문자와 글자 사이 공백·점·하이픈·밑줄·슬래시는 무시하고
	 * (Next.js·NextJS), 앞뒤가 영문자·숫자로 이어지면 다른 이름으로 본다 (Java ≠ JavaScript, Go ≠ Google).
	 */
	static boolean containsName(String text, String name) {
		Pattern p = namePattern(name);
		return p != null && p.matcher(text).find();
	}

	private static Pattern namePattern(String name) {
		String n = name.toLowerCase(Locale.ROOT).replaceAll("[\\s.\\-_/]", "");
		if (n.isEmpty()) {
			return null;
		}
		StringBuilder regex = new StringBuilder("(?<![A-Za-z0-9])");
		for (int i = 0; i < n.length(); i++) {
			if (i > 0) {
				regex.append("[\\s.\\-_/]*");
			}
			regex.append(Pattern.quote(String.valueOf(n.charAt(i))));
		}
		return Pattern.compile(regex.append("(?![A-Za-z0-9])").toString(),
				Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
	}

	/** name 이 든 본문 한 줄의 [시작, 끝) (앞뒤 공백 제외, 인용 길이 한도 이내). from 뒤의 줄을 먼저 고른다. */
	static int[] lineWithName(String body, String name, int from) {
		Pattern pattern = namePattern(name);
		if (pattern == null) {
			return null;
		}
		int[] first = null;
		int start = 0;
		while (start <= body.length()) {
			int end = body.indexOf('\n', start);
			if (end < 0) {
				end = body.length();
			}
			int s = start;
			int e = end;
			while (s < e && Character.isWhitespace(body.charAt(s))) {
				s++;
			}
			while (e > s && Character.isWhitespace(body.charAt(e - 1))) {
				e--;
			}
			if (e > s && e - s <= MAX_QUOTE && pattern.matcher(body.substring(s, e)).find()) {
				if (s >= from) {
					return new int[] { s, e };
				}
				if (first == null) {
					first = new int[] { s, e };
				}
			}
			start = end + 1;
		}
		return first;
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
