package com.ssafy.jobslab.domain.ai.service;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import tools.jackson.databind.JsonNode;

/**
 * S-34 자소서 초안(COVER_DRAFT)·첨삭(COVER_REVIEW) 검사기가 같이 쓰는 검사.
 * <p>
 * 숫자 검사는 사람이 읽는 입력 텍스트(공고 제목·회사·직무·요구 이름·경험 제목·역량 이름·문항·글자 수 한도, 첨삭은 사용자의 글)에서
 * 완전한 수 값 집합을 만들고, 출력의 수 값이 그 집합에 있는지 본다. 근거 id(REQ-12, EXP-3)와 경험 날짜(2026-11-02)의 숫자는
 * 집합에 넣지 않고, 부분 문자열로 찾지 않는다(12 가 120 이나 2026 에 들어 있다고 통과시키지 않는다).
 */
final class CoverChecks {

	/** 쉼표 천 단위와 소수를 한 수로 읽는다: 1,000 · 3.5 · 20. */
	private static final Pattern NUMBER = Pattern.compile("\\d+(?:,\\d{3})*(?:\\.\\d+)?");

	private CoverChecks() {
	}

	/** 텍스트들 안의 수 값(정규화한 문자열) 집합. */
	static Set<String> numbersOf(Collection<String> texts) {
		Set<String> numbers = new HashSet<>();
		for (String text : texts) {
			if (text == null) {
				continue;
			}
			Matcher m = NUMBER.matcher(text);
			while (m.find()) {
				numbers.add(normalize(m.group()));
			}
		}
		return numbers;
	}

	/** text 안의 수 중 allowed 에 없는 첫 번째 수. 모두 있으면 null. */
	static String firstUnknownNumber(String text, Set<String> allowed) {
		Matcher m = NUMBER.matcher(text);
		while (m.find()) {
			if (!allowed.contains(normalize(m.group()))) {
				return m.group();
			}
		}
		return null;
	}

	private static String normalize(String token) {
		return new BigDecimal(token.replace(",", "")).stripTrailingZeros().toPlainString();
	}

	/** 글자 수: 공백을 포함해 센다 (유니코드 코드 포인트). */
	static int charCount(String text) {
		return text.codePointCount(0, text.length());
	}

	/**
	 * 근거 id 배열을 읽어 {id(숫자), name} 목록으로 바꾼다. 입력에 없는 id 면 실패 코드를 돌려주고, 없거나 비어 있으면 빈 목록이다.
	 */
	static String refs(JsonNode ids, Map<String, String> allowed, List<Map<String, Object>> out) {
		if (ids == null || ids.isNull()) {
			return null;
		}
		if (!ids.isArray()) {
			return "UNKNOWN_EVIDENCE_ID";
		}
		for (JsonNode idNode : ids) {
			String id = idNode.isString() ? idNode.asString().strip() : null;
			if (id == null || !allowed.containsKey(id)) {
				return "UNKNOWN_EVIDENCE_ID";
			}
			long number = Long.parseLong(id.substring(id.indexOf('-') + 1));
			if (out.stream().noneMatch(o -> o.get("id").equals(number))) {
				Map<String, Object> ref = new LinkedHashMap<>();
				ref.put("id", number);
				ref.put("name", allowed.get(id));
				out.add(ref);
			}
		}
		return null;
	}

	/** 문자열 칸이면 앞뒤 공백을 뗀 값, 아니거나 비어 있으면 null. */
	static String text(JsonNode node) {
		if (node == null || !node.isString()) {
			return null;
		}
		String s = node.asString().strip();
		return s.isEmpty() ? null : s;
	}

	/** 문항 번호(1부터). 정수가 아니면 -1. */
	static int number(JsonNode node) {
		return node != null && node.isIntegralNumber() && node.canConvertToInt() ? node.asInt() : -1;
	}

	/** 공백을 한 칸으로 줄이고 앞뒤를 뗀다. 인용이 글에 있는지 볼 때 쓴다. */
	static String squash(String text) {
		return text.replaceAll("\\s+", " ").strip();
	}

	/**
	 * 사용자의 글에 이름(기술·역량)이 나오는지. 영문·숫자 이름은 앞뒤가 영문·숫자가 아닐 때만 인정하고(C 가 Cloud 에 들어 있다고
	 * 보지 않는다), 한글이 든 이름은 공백을 뺀 글에 들어 있으면 인정한다. 대소문자는 가리지 않는다.
	 */
	static boolean mentions(String text, String name) {
		if (name == null || name.isBlank()) {
			return false;
		}
		String lower = text.toLowerCase();
		String n = name.strip().toLowerCase();
		boolean ascii = n.chars().allMatch(c -> c < 128);
		if (ascii) {
			String body = Pattern.quote(n).replace(" ", "\\E\\s*\\Q");
			return Pattern.compile("(?<![a-z0-9])" + body + "(?![a-z0-9])").matcher(lower).find();
		}
		return lower.replaceAll("\\s+", "").contains(n.replaceAll("\\s+", ""));
	}

}
