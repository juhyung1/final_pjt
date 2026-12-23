package com.ssafy.jobslab.domain.ai.service;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import tools.jackson.databind.JsonNode;

/**
 * S-35 자소서 초안(COVER_DRAFT)·첨삭(COVER_REVIEW) 검사기가 같이 쓰는 검사.
 * <p>
 * 숫자 검사는 사람이 읽는 입력 텍스트(공고 제목·회사·직무·요구 이름·경험 제목·역량 이름·문항·글자 수 한도, 첨삭은 사용자의 글)에서
 * 완전한 수 값 집합을 만들고, 출력의 수 값이 그 집합에 있는지 본다. 근거 id(REQ-12, EXP-3)와 경험 날짜(2026-11-02)의 숫자는
 * 집합에 넣지 않고, 부분 문자열로 찾지 않는다(12 가 120 이나 2026 에 들어 있다고 통과시키지 않는다).
 */
final class CoverChecks {

	private CoverChecks() {
	}

	/** 사람이 읽는 텍스트들 안의 완전한 수 값 집합 (공용 NumericClaims: 근거 id·날짜는 뺀다). */
	static Set<BigDecimal> numbersOf(Collection<String> texts) {
		Set<BigDecimal> numbers = new HashSet<>();
		for (String text : texts) {
			numbers.addAll(NumericClaims.numbersIn(text));
		}
		return numbers;
	}

	private static final List<String> KOREAN_COUNTS = List.of("한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열");
	private static final java.util.regex.Pattern KOREAN_COUNT = java.util.regex.Pattern
			.compile("(?<![가-힣])(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열) ?(?:명|번|개|가지|곳|시간|달|주|차례|배)");

	/** numbersOf 에 "두 명", "세 번"처럼 한글로 쓴 수(1~10)를 더한다. AI 가 "2명"으로 옮겨 써도 지어낸 숫자로 보지 않는다.
	 * BigDecimal 은 10 과 1E+1 을 다른 값으로 보므로 NumericClaims 와 같게 끝의 0 을 정리해 넣는다. */
	static Set<BigDecimal> countsOf(Collection<String> texts) {
		Set<BigDecimal> numbers = numbersOf(texts);
		for (String text : texts) {
			KOREAN_COUNT.matcher(text).results()
					.forEach(m -> numbers.add(BigDecimal.valueOf(KOREAN_COUNTS.indexOf(m.group(1)) + 1).stripTrailingZeros()));
		}
		return numbers;
	}

	/** 출력 문장에 입력에 없는 수 값이 있으면 true. */
	static boolean hasUnknownNumber(String text, Set<BigDecimal> allowed) {
		return NumericClaims.hasUnsupportedNumber(text, allowed);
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
