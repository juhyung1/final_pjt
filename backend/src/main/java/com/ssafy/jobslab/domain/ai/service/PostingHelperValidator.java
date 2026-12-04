package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * S-20 AI 공고 도우미 응답 검사 (posting-helper-v1).
 * <p>
 * 근거 id(REQ-·EXP-)는 입력에 준 것만 허용하고, 입력에 없으면 실패다. 요구 근거가 없는 질문과 경험 근거가 없는 답변 힌트는 화면에 보이지 않게
 * 뺀다. 공백 역량은 서버가 정한 목록을 그대로 쓰고 모델은 역량마다 문장만 쓴다(입력에 없는 역량 id 는 실패). 요약·공백 문장에 입력에 없는 숫자가
 * 있으면 실패다. 결과의 경험·요구 이름은 모델 값이 아니라 입력에서 서버가 채운다.
 */
public final class PostingHelperValidator {

	static final int MAX_QUESTIONS = 5;
	static final int MAX_TEXT = 300;

	private static final Pattern NUMBER = Pattern.compile("\\d+");

	private PostingHelperValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, PostingHelperPrompt.Input input) {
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
		JsonNode questionNodes = root.get("questions");
		if (questionNodes == null || !questionNodes.isArray()) {
			return ValidationResult.fail("INVALID_QUESTIONS");
		}

		List<Map<String, Object>> questions = new ArrayList<>();
		for (JsonNode q : questionNodes) {
			if (questions.size() == MAX_QUESTIONS) {
				break;
			}
			String question = text(q.get("question"));
			List<Map<String, Object>> requirements = new ArrayList<>();
			String error = refs(q.get("requirementIds"), input.requirementNames(), requirements);
			if (error != null) {
				return ValidationResult.fail(error);
			}
			List<Map<String, Object>> experiences = new ArrayList<>();
			error = refs(q.get("experienceIds"), input.experienceTitles(), experiences);
			if (error != null) {
				return ValidationResult.fail(error);
			}
			if (question == null || requirements.isEmpty()) {
				continue; // 공고 요구에 닿지 않는 질문은 근거가 없어서 뺀다
			}
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("question", question);
			item.put("requirements", requirements);
			item.put("experiences", experiences);
			item.put("answerHint", experiences.isEmpty() ? null : text(q.get("answerHint")));
			questions.add(item);
		}
		if (questions.isEmpty()) {
			return ValidationResult.fail("QUESTION_WITHOUT_EVIDENCE");
		}

		Map<Long, String> notes = new HashMap<>();
		JsonNode noteNodes = root.get("gapNotes");
		if (noteNodes != null && !noteNodes.isArray()) {
			return ValidationResult.fail("INVALID_GAP_NOTES");
		}
		if (noteNodes != null) {
			for (JsonNode n : noteNodes) {
				JsonNode idNode = n.get("competencyId");
				if (idNode == null || !idNode.canConvertToLong()) {
					return ValidationResult.fail("UNKNOWN_GAP_COMPETENCY");
				}
				long competencyId = idNode.asLong();
				if (input.gaps().stream().noneMatch(g -> g.competencyId() == competencyId)) {
					return ValidationResult.fail("UNKNOWN_GAP_COMPETENCY");
				}
				String note = text(n.get("text"));
				if (note != null) {
					notes.putIfAbsent(competencyId, note);
				}
			}
		}

		StringBuilder numbered = new StringBuilder(summary);
		notes.values().forEach(n -> numbered.append(' ').append(n));
		Matcher m = NUMBER.matcher(numbered);
		while (m.find()) {
			if (!input.inputJson().contains(m.group())) {
				return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
			}
		}

		List<Map<String, Object>> gaps = new ArrayList<>();
		for (PostingHelperPrompt.Gap g : input.gaps()) {
			Map<String, Object> gap = new LinkedHashMap<>();
			gap.put("competencyId", g.competencyId());
			gap.put("competencyName", g.competencyName());
			gap.put("requirementType", g.requirementType());
			gap.put("sentence", notes.get(g.competencyId()));
			gaps.add(gap);
		}

		Map<String, Object> body = new LinkedHashMap<>();
		body.put("postingId", input.postingId());
		body.put("summary", summary);
		body.put("questions", questions);
		body.put("gaps", gaps);
		body.put("hasExperience", input.hasExperience());
		body.put("promptVersion", PostingHelperPrompt.VERSION);
		return new ValidationResult(body, null);
	}

	/**
	 * 근거 id 배열을 읽어 {id(숫자), name 또는 title} 목록으로 바꾼다. 입력에 없는 id 면 실패 코드를 돌려주고, 없거나 비어 있으면 빈 목록이다.
	 */
	private static String refs(JsonNode ids, Map<String, String> allowed, List<Map<String, Object>> out) {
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
