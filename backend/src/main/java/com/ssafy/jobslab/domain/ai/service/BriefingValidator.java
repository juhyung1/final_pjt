package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 모델 응답을 검사하고 화면이 읽는 모양(통합명세서 17.2)으로 다시 만든다.
 * 근거 id 가 빠진 주장은 화면에 보이지 않게 뺀다. 주장이 있었는데 모두 빠지거나, 입력에 없는 근거 id 를 쓰면 실패다. 모델이 준 analysisId·status·evidenceType 은 믿지 않고 서버가 채운다.
 */
public final class BriefingValidator {

	private static final Logger log = LoggerFactory.getLogger(BriefingValidator.class);

	static final int MAX_CLAIMS = 5;
	static final int MAX_LINES = 3;
	static final int MAX_TEXT = 300;

	private BriefingValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, BriefingPrompt.Input input) {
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
		List<Map<String, Object>> claims = new ArrayList<>();
		JsonNode claimNodes = root.get("claims");
		if (claimNodes != null && !claimNodes.isArray()) {
			return ValidationResult.fail("INVALID_CLAIMS");
		}
		int dropped = 0;
		if (claimNodes != null) {
			for (JsonNode c : claimNodes) {
				if (claims.size() == MAX_CLAIMS) {
					break;
				}
				String claimText = text(c.get("text"));
				JsonNode ids = c.get("evidenceIds");
				// 모델이 "기록이 없어 판단할 수 없다"처럼 근거 없는 문장을 claims 에 넣는 일이 잦다 (WT-04 리허설 12/03).
				// 근거 없는 주장은 보여 주지 않는다는 원칙은 그대로 두고, 그 주장만 빼서 나머지 결과를 살린다.
				if (claimText == null || ids == null || !ids.isArray() || ids.isEmpty()) {
					dropped++;
					continue;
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
				claim.put("evidenceType", evidenceType(evidenceIds));
				claims.add(claim);
			}
		}
		if (dropped > 0 && claims.isEmpty()) {
			return ValidationResult.fail("CLAIM_WITHOUT_EVIDENCE");
		}
		if (dropped > 0) {
			log.info("briefing analysisId={} 근거 없는 주장 {}개를 뺐다", input.analysisId(), dropped);
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("analysisId", input.analysisId());
		body.put("status", input.partial() ? "PARTIAL" : "COMPLETE");
		body.put("summary", summary);
		body.put("claims", claims);
		body.put("uncertainties", lines(root.get("uncertainties")));
		body.put("nextQuestions", lines(root.get("nextQuestions")));
		body.put("promptVersion", BriefingPrompt.VERSION);
		return new ValidationResult(body, null);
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
