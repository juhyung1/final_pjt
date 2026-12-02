package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 모델 응답을 검사하고 화면이 읽는 모양(통합명세서 17.2)으로 다시 만든다.
 * 근거 id 가 입력에 없거나 빠진 주장이 있으면 실패다. 모델이 준 analysisId·status·evidenceType 은 믿지 않고 서버가 채운다.
 */
public final class BriefingValidator {

	static final int MAX_CLAIMS = 5;
	static final int MAX_LINES = 3;
	static final int MAX_TEXT = 300;

	private BriefingValidator() {
	}

	/** body 는 저장할 결과 JSON 의 Map, error 는 실패 이유 코드. 둘 중 하나만 있다. */
	public record Result(Map<String, Object> body, String error) {

		static Result fail(String error) {
			return new Result(null, error);
		}

		public boolean ok() {
			return body != null;
		}
	}

	public static Result validate(ObjectMapper objectMapper, String content, BriefingPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return Result.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return Result.fail("INVALID_JSON");
		}
		String summary = text(root.get("summary"));
		if (summary == null) {
			return Result.fail("MISSING_SUMMARY");
		}
		List<Map<String, Object>> claims = new ArrayList<>();
		JsonNode claimNodes = root.get("claims");
		if (claimNodes != null && !claimNodes.isArray()) {
			return Result.fail("INVALID_CLAIMS");
		}
		if (claimNodes != null) {
			for (JsonNode c : claimNodes) {
				if (claims.size() == MAX_CLAIMS) {
					break;
				}
				String claimText = text(c.get("text"));
				JsonNode ids = c.get("evidenceIds");
				if (claimText == null || ids == null || !ids.isArray() || ids.isEmpty()) {
					return Result.fail("CLAIM_WITHOUT_EVIDENCE");
				}
				List<String> evidenceIds = new ArrayList<>();
				for (JsonNode id : ids) {
					String value = id.isString() ? id.asString().strip() : null;
					if (value == null || !input.allowedIds().contains(value)) {
						return Result.fail("UNKNOWN_EVIDENCE_ID");
					}
					if (!evidenceIds.contains(value)) {
						evidenceIds.add(value);
					}
				}
				Map<String, Object> claim = new LinkedHashMap<>();
				claim.put("text", claimText);
				claim.put("evidenceIds", evidenceIds);
				claim.put("evidenceType", evidenceType(evidenceIds));
				claims.add(claim);
			}
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("analysisId", input.analysisId());
		body.put("status", input.partial() ? "PARTIAL" : "COMPLETE");
		body.put("summary", summary);
		body.put("claims", claims);
		body.put("uncertainties", lines(root.get("uncertainties")));
		body.put("nextQuestions", lines(root.get("nextQuestions")));
		body.put("promptVersion", BriefingPrompt.VERSION);
		return new Result(body, null);
	}

	/** 근거 종류가 하나면 그 종류(EXPERIENCE·CHECKIN·POSTING), 섞이면 MIXED. */
	static String evidenceType(List<String> ids) {
		Set<String> types = new java.util.HashSet<>();
		for (String id : ids) {
			types.add(switch (id.substring(0, id.indexOf('-'))) {
				case "EXP" -> "EXPERIENCE";
				case "CHK" -> "CHECKIN";
				default -> "POSTING";
			});
		}
		return types.size() == 1 ? types.iterator().next() : "MIXED";
	}

	private static List<String> lines(JsonNode node) {
		List<String> result = new ArrayList<>();
		if (node == null || !node.isArray()) {
			return result;
		}
		for (JsonNode n : node) {
			String t = text(n);
			if (t != null && result.size() < MAX_LINES) {
				result.add(t);
			}
		}
		return result;
	}

	private static String text(JsonNode node) {
		if (node == null || !node.isString()) {
			return null;
		}
		String s = node.asString().strip();
		if (s.isEmpty()) {
			return null;
		}
		return s.length() <= MAX_TEXT ? s : s.substring(0, MAX_TEXT) + "…";
	}

}
