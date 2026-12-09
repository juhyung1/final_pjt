package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * S-35 C1 자소서 초안 응답 검사 (cover-draft-v1).
 * <ul>
 * <li>근거 id(REQ-·EXP-)는 입력에 준 것만 허용한다. 입력에 없으면 UNKNOWN_EVIDENCE_ID (재시도 1회).</li>
 * <li>문항마다 답이 하나씩 있어야 한다(MISSING_ANSWER), 경험 근거가 있는 문단이 하나 이상 있어야 한다(ANSWER_WITHOUT_EXPERIENCE).</li>
 * <li>글자 수는 문단 글을 이어 붙인 길이(공백 포함, 문단 사이 줄바꿈은 세지 않음)다. 한도의 105% 까지는 통과시키고(모델이 글자 수를
 * 정확히 세지 못하므로), 넘으면 LENGTH_EXCEEDED. 한도를 넘었지만 105% 안이면 화면이 overBy 로 알린다.</li>
 * <li>숫자는 사람이 읽는 입력 텍스트에 있는 수 값만 허용한다 (NUMBER_NOT_IN_INPUT). 근거 id·날짜의 숫자는 집합에 넣지 않는다.</li>
 * </ul>
 * 경험 근거가 없는 문단은 빼지 않고 grounded=false 로 표시해 화면이 구분한다. 인용한 경험이 있어도 문단이 공고 요구 기술(이름·별칭)을 쓰는데
 * 인용한 경험의 제목·역량 이름에 그 기술이 없으면 grounded=false 와 unsupportedSkills 로 표시한다(검사 실패나 재시도는 아니다). 경험·요구 이름은 모델 값이 아니라 입력에서 서버가 채운다.
 */
public final class CoverDraftValidator {

	/** 글자 수 한도에 더해 주는 여유 비율(5%). */
	static final double LENGTH_SLACK = 1.05;
	static final int MAX_PARAGRAPHS = 8;
	static final int MAX_PARAGRAPH_CHARS = 2200;

	private CoverDraftValidator() {
	}

	/** 문단 글에 나오는 공고 기술 중 인용한 경험(제목·역량 이름)에 없는 것. 인용한 경험이 없으면 비어 있다(이미 근거 없음). */
	private static List<String> unsupportedSkills(String text, List<Map<String, Object>> experiences,
			CoverDraftPrompt.Input input) {
		if (experiences.isEmpty() || input.skillTerms().isEmpty()) {
			return List.of();
		}
		List<String> texts = experiences.stream().map(e -> input.experienceTexts().get("EXP-" + e.get("id"))).filter(java.util.Objects::nonNull)
				.toList();
		return SkillMentions.unsupported(text, texts, input.skillTerms());
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, CoverDraftPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject() || root.get("answers") == null || !root.get("answers").isArray()) {
			return ValidationResult.fail("INVALID_ANSWERS");
		}
		Map<Integer, JsonNode> byNo = new LinkedHashMap<>();
		for (JsonNode a : root.get("answers")) {
			int no = CoverChecks.number(a.get("no"));
			if (no < 1 || no > input.questions().size() || byNo.putIfAbsent(no, a) != null) {
				return ValidationResult.fail("INVALID_ANSWERS");
			}
		}

		List<Map<String, Object>> answers = new ArrayList<>();
		for (int i = 0; i < input.questions().size(); i++) {
			CoverQuestion question = input.questions().get(i);
			JsonNode answer = byNo.get(i + 1);
			if (answer == null) {
				return ValidationResult.fail("MISSING_ANSWER");
			}
			JsonNode paragraphNodes = answer.get("paragraphs");
			if (paragraphNodes == null || !paragraphNodes.isArray() || paragraphNodes.isEmpty()
					|| paragraphNodes.size() > MAX_PARAGRAPHS) {
				return ValidationResult.fail("INVALID_PARAGRAPHS");
			}
			List<Map<String, Object>> paragraphs = new ArrayList<>();
			int chars = 0;
			boolean anyGrounded = false;
			for (JsonNode p : paragraphNodes) {
				String text = CoverChecks.text(p.get("text"));
				if (text == null || text.length() > MAX_PARAGRAPH_CHARS) {
					return ValidationResult.fail("INVALID_PARAGRAPHS");
				}
				List<Map<String, Object>> experiences = new ArrayList<>();
				String error = CoverChecks.refs(p.get("experienceIds"), input.experienceTitles(), experiences);
				if (error != null) {
					return ValidationResult.fail(error);
				}
				List<Map<String, Object>> requirements = new ArrayList<>();
				error = CoverChecks.refs(p.get("requirementIds"), input.requirementNames(), requirements);
				if (error != null) {
					return ValidationResult.fail(error);
				}
				if (CoverChecks.hasUnknownNumber(text, input.allowedNumbers())) {
					return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
				}
				chars += CoverChecks.charCount(text);
				anyGrounded |= !experiences.isEmpty();
				Map<String, Object> item = new LinkedHashMap<>();
				item.put("text", text);
				// 인용한 경험 글에 없는 공고 기술을 쓴 문단은 근거 없음으로만 표시한다. 검사 실패나 재시도로 번지지 않게 anyGrounded 는 위에서 정했다.
				List<String> unsupported = unsupportedSkills(text, experiences, input);
				item.put("grounded", !experiences.isEmpty() && unsupported.isEmpty());
				if (!unsupported.isEmpty()) {
					item.put("unsupportedSkills", unsupported);
				}
				item.put("experiences", experiences);
				item.put("requirements", requirements);
				paragraphs.add(item);
			}
			if (chars > (int) (question.limit() * LENGTH_SLACK)) {
				return ValidationResult.fail("LENGTH_EXCEEDED");
			}
			if (!anyGrounded) {
				return ValidationResult.fail("ANSWER_WITHOUT_EXPERIENCE");
			}
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("no", i + 1);
			item.put("question", question.question());
			item.put("limit", question.limit());
			item.put("charCount", chars);
			item.put("overBy", Math.max(0, chars - question.limit()));
			item.put("paragraphs", paragraphs);
			answers.add(item);
		}

		Map<String, Object> body = new LinkedHashMap<>();
		body.put("kind", "DRAFT");
		body.put("postingId", input.postingId());
		body.put("requestHash", input.requestHash());
		body.put("answers", answers);
		body.put("promptVersion", CoverDraftPrompt.VERSION);
		return new ValidationResult(body, null);
	}

}
