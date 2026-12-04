package com.ssafy.jobslab.domain.ai.service;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * AI 출력 문장의 숫자 주장을 입력과 맞춰 보는 공용 도구.
 * <p>
 * 숫자는 "완전한 수 값"으로 비교한다(3, 3.5, 1,000 → 1000). 문자열 부분 일치가 아니라서 "20"은 "2026"·"120"과 같지 않다.
 * 근거 id(EXP-20·REQ-3·CHK-1 같은 대문자-숫자), 날짜(2026-11-02 등)와 그 구성 숫자는 양쪽 모두에서 뺀다.
 * 입력 쪽은 JSON 에서 사람이 읽는 문자열 값과 서버가 준 수치만 모으고, id·date·competencyId 필드는 건너뛴다.
 */
final class NumericClaims {

	private static final Pattern DATE = Pattern.compile("(?<!\\d)\\d{4}[-./]\\d{1,2}[-./]\\d{1,2}(?!\\d)");
	private static final Pattern EVIDENCE_ID = Pattern.compile("(?<![A-Za-z])[A-Z]{2,}-\\d+");
	private static final Pattern NUMBER = Pattern.compile("(?<!\\d)(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)");

	/** 입력 JSON 에서 숫자를 모으지 않는 필드 (내부 id·날짜). */
	private static final Set<String> SKIPPED_FIELDS = Set.of("id", "date", "competencyId");

	private NumericClaims() {
	}

	/** 문장 하나의 완전한 수 값 집합. id 표기와 날짜는 뺀다. */
	static Set<BigDecimal> numbersIn(String text) {
		Set<BigDecimal> out = new HashSet<>();
		collect(text, out);
		return out;
	}

	/** 입력 JSON 의 의미 있는 텍스트·수치 필드에서 모은 완전한 수 값 집합. JSON 이 깨졌으면 빈 집합이다. */
	static Set<BigDecimal> numbersInJson(ObjectMapper objectMapper, String json) {
		Set<BigDecimal> out = new HashSet<>();
		try {
			walk(objectMapper.readTree(json), out);
		} catch (JacksonException e) {
			// 빈 집합 그대로: 입력을 읽을 수 없으면 어떤 숫자도 근거가 되지 않는다
		}
		return out;
	}

	/** 출력 문장의 숫자 중 입력 집합에 없는 것이 하나라도 있으면 true. */
	static boolean hasUnsupportedNumber(String claimText, Set<BigDecimal> inputNumbers) {
		return !inputNumbers.containsAll(numbersIn(claimText));
	}

	private static void walk(JsonNode node, Set<BigDecimal> out) {
		if (node == null) {
			return;
		}
		if (node.isObject()) {
			for (var e : node.properties()) {
				if (!SKIPPED_FIELDS.contains(e.getKey())) {
					walk(e.getValue(), out);
				}
			}
		} else if (node.isArray()) {
			for (JsonNode child : node) {
				walk(child, out);
			}
		} else if (node.isString()) {
			collect(node.asString(), out);
		} else if (node.isNumber()) {
			out.add(normalize(node.decimalValue()));
		}
	}

	private static void collect(String text, Set<BigDecimal> out) {
		if (text == null) {
			return;
		}
		String cleaned = EVIDENCE_ID.matcher(DATE.matcher(text).replaceAll(" ")).replaceAll(" ");
		Matcher m = NUMBER.matcher(cleaned);
		while (m.find()) {
			out.add(normalize(new BigDecimal(m.group(1).replace(",", ""))));
		}
	}

	private static BigDecimal normalize(BigDecimal value) {
		return value.signum() == 0 ? BigDecimal.ZERO : value.stripTrailingZeros();
	}

}
