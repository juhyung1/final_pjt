package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 회고 코칭 응답을 검사하고 화면(S-15, experiments.js normalizeCoaching)이 읽는 모양으로 다시 만든다.
 * 요약·주장 1개 이상·다음 행동 1개 이상이 있어야 하고, 주장마다 입력에 있는 근거 id 가 1개 이상 있어야 한다.
 * experimentId·analysisId 는 모델 값이 아니라 서버가 채운다.
 */
public final class RetroValidator {

	static final int MAX_CLAIMS = 5;
	static final int MAX_ACTIONS = 3;
	static final int MAX_TEXT = 300;

	private RetroValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, RetroPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return ValidationResult.fail("INVALID_JSON");
		}
		String summary = text(root.get("summary"));
		if (summary == null) {
			return ValidationResult.fail("MISSING_SUMMARY");
		}
		JsonNode claimNodes = root.get("claims");
		if (claimNodes == null || !claimNodes.isArray() || claimNodes.isEmpty()) {
			return ValidationResult.fail("MISSING_CLAIMS");
		}
		List<Map<String, Object>> claims = new ArrayList<>();
		for (JsonNode c : claimNodes) {
			if (claims.size() == MAX_CLAIMS) {
				break;
			}
			String claimText = text(c.get("text"));
			JsonNode ids = c.get("evidenceIds");
			if (claimText == null || ids == null || !ids.isArray() || ids.isEmpty()) {
				return ValidationResult.fail("CLAIM_WITHOUT_EVIDENCE");
			}
			List<String> evidenceIds = new ArrayList<>();
			for (JsonNode id : ids) {
				String value = id.isString() ? id.asString().strip() : null;
				if (value == null || !input.allowedIds().contains(value)) {
					return ValidationResult.fail("UNKNOWN_EVIDENCE_ID");
				}
				if (!evidenceIds.contains(value)) {
					evidenceIds.add(value);
				}
			}
			Map<String, Object> claim = new LinkedHashMap<>();
			claim.put("text", claimText);
			claim.put("evidenceIds", evidenceIds);
			claims.add(claim);
		}
		List<String> actions = new ArrayList<>();
		JsonNode actionNodes = root.get("nextActions");
		if (actionNodes != null && actionNodes.isArray()) {
			for (JsonNode a : actionNodes) {
				String t = text(a);
				if (t != null && actions.size() < MAX_ACTIONS) {
					actions.add(t);
				}
			}
		}
		if (actions.isEmpty()) {
			return ValidationResult.fail("MISSING_NEXT_ACTIONS");
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("experimentId", input.experimentId());
		body.put("analysisId", input.analysisId());
		body.put("summary", summary);
		body.put("claims", claims);
		body.put("nextActions", actions);
		body.put("promptVersion", RetroPrompt.VERSION);
		return new ValidationResult(body, null);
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
