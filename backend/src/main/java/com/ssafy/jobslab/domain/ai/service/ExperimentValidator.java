package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 실험 제안 응답을 검사한다 (05 문서 2.1 서버 검증).
 * 가용 시간을 넘거나 결과물·완료 조건이 없는 제안, 입력에 없는 근거 id 는 실패다.
 * 화면에 보여 줄 근거(제목 등)는 모델이 아니라 서버가 가진 입력에서 채운다.
 */
public final class ExperimentValidator {

	static final int MAX_PROPOSALS = 2;
	static final int MAX_TASK = 500;
	/** experiment.expected_output·criterion 칸(VARCHAR 255)과 화면 입력 한도(200자)에 맞춘다. */
	static final int MAX_TEXT = 200;
	static final int MAX_REASON = 300;

	private ExperimentValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, ExperimentPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return ValidationResult.fail("INVALID_JSON");
		}
		JsonNode nodes = root.get("proposals");
		if (nodes == null || !nodes.isArray() || nodes.isEmpty()) {
			return ValidationResult.fail("NO_PROPOSALS");
		}
		List<Map<String, Object>> proposals = new ArrayList<>();
		int totalMinutes = 0;
		for (JsonNode p : nodes) {
			if (proposals.size() == MAX_PROPOSALS) {
				break; // 3개 이상이면 앞의 2개만 쓴다
			}
			String task = text(p.get("task"));
			String expectedOutput = text(p.get("expectedOutput"));
			String criterion = text(p.get("criterion"));
			String retroQuestion = text(p.get("retroQuestion"));
			String reason = text(p.get("reason"));
			if (task == null) {
				return ValidationResult.fail("MISSING_TASK");
			}
			if (expectedOutput == null || criterion == null) {
				return ValidationResult.fail("MISSING_OUTPUT_OR_CRITERION");
			}
			if (retroQuestion == null || reason == null) {
				return ValidationResult.fail("MISSING_REASON_OR_QUESTION");
			}
			if (task.length() > MAX_TASK || expectedOutput.length() > MAX_TEXT || criterion.length() > MAX_TEXT
					|| retroQuestion.length() > MAX_TEXT || reason.length() > MAX_REASON) {
				return ValidationResult.fail("TEXT_TOO_LONG");
			}
			JsonNode minutes = p.get("budgetMinutes");
			if (minutes == null || !minutes.isIntegralNumber() || minutes.asInt() < ExperimentPrompt.MIN_BUDGET) {
				return ValidationResult.fail("INVALID_BUDGET");
			}
			totalMinutes += minutes.asInt();
			if (totalMinutes > input.availableMinutes()) {
				return ValidationResult.fail("OVER_AVAILABLE_TIME");
			}
			List<Map<String, Object>> evidence = new ArrayList<>();
			JsonNode ids = p.get("evidenceIds");
			if (ids != null && !ids.isArray()) {
				return ValidationResult.fail("UNKNOWN_EVIDENCE_ID");
			}
			if (ids != null) {
				for (JsonNode id : ids) {
					String value = id.isString() ? id.asString().strip() : null;
					Map<String, Object> source = value == null ? null : input.evidence().get(value);
					if (source == null) {
						return ValidationResult.fail("UNKNOWN_EVIDENCE_ID");
					}
					Map<String, Object> e = new LinkedHashMap<>();
					e.put("id", value);
					e.putAll(source);
					if (!evidence.contains(e)) {
						evidence.add(e);
					}
				}
			}
			if (evidence.isEmpty() && !input.evidence().isEmpty()) {
				return ValidationResult.fail("PROPOSAL_WITHOUT_EVIDENCE");
			}
			Map<String, Object> proposal = new LinkedHashMap<>();
			proposal.put("task", task);
			proposal.put("reason", reason);
			proposal.put("budgetMinutes", minutes.asInt());
			proposal.put("expectedOutput", expectedOutput);
			proposal.put("criterion", criterion);
			proposal.put("retroQuestion", retroQuestion);
			proposal.put("evidence", evidence);
			proposals.add(proposal);
		}
		Map<String, Object> body = new LinkedHashMap<>();
		body.put("analysisId", input.analysisId());
		body.put("jobRoleId", input.jobRoleId());
		body.put("jobRoleName", input.jobRoleName());
		body.put("availableMinutes", input.availableMinutes());
		body.put("proposals", proposals);
		body.put("promptVersion", ExperimentPrompt.VERSION);
		return new ValidationResult(body, null);
	}

	private static String text(JsonNode node) {
		if (node == null || !node.isString()) {
			return null;
		}
		String s = node.asString().strip();
		return s.isEmpty() ? null : s;
	}

}
