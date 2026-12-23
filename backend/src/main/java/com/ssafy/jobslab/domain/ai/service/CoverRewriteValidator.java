package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * S-35 C3 다시 쓰기 응답 검사 (cover-rewrite-v1).
 * <ul>
 * <li>문항마다 글이 하나씩 있어야 한다 (INVALID_ANSWERS, MISSING_ANSWER).</li>
 * <li>숫자는 지원자의 글·보완 답변·경험·공고에 있는 값만 허용한다. 없는 숫자가 든 문장은 빼고 isTrimmed 로 알리고, 글이 반도 남지 않으면
 * NUMBER_NOT_IN_INPUT.</li>
 * <li>글자 수(줄바꿈 포함)가 한도의 120% 를 넘으면 LENGTH_EXCEEDED. 그 안이면 overBy 로 알린다.</li>
 * <li>원래 글과 같은 글이면 다시 쓴 것이 아니다 (REWRITE_UNCHANGED).</li>
 * </ul>
 * 공고 기술 중 글·답변·경험 어디에도 없는 것을 썼으면 실패가 아니라 unsupportedSkills 로 알려 사용자가 확인하게 한다.
 */
public final class CoverRewriteValidator {

	/** 다시 쓴 글은 사용자가 확인하고 줄일 수 있어서 초안(5%)보다 넉넉히 받는다. 넘친 만큼은 overBy 로 알린다. */
	static final double LENGTH_SLACK = 1.2;

	private CoverRewriteValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, CoverRewritePrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject() || root.get("answers") == null || !root.get("answers").isArray()) {
			return ValidationResult.fail("INVALID_ANSWERS");
		}
		int size = input.questions().size();
		Map<Integer, JsonNode> nodes = new HashMap<>();
		for (JsonNode a : root.get("answers")) {
			int no = size == 1 ? 1 : CoverChecks.number(a.get("no"));
			if (no >= 1 && no <= size) {
				nodes.putIfAbsent(no, a);
			}
		}

		List<Map<String, Object>> answers = new ArrayList<>();
		for (int i = 0; i < input.questions().size(); i++) {
			CoverQuestion question = input.questions().get(i);
			JsonNode node = nodes.get(i + 1);
			String written = node == null ? null : CoverChecks.text(node.get("text"));
			if (written == null) {
				return ValidationResult.fail("MISSING_ANSWER");
			}
			String full = withoutQuestion(written, question.question());
			if (full.isBlank()) {
				return ValidationResult.fail("MISSING_ANSWER");
			}
			String text = withoutUnknownNumbers(full, input);
			if (CoverChecks.charCount(text) * 2 < CoverChecks.charCount(full)) {
				return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
			}
			if (CoverChecks.squash(text).equals(CoverChecks.squash(question.text()))) {
				return ValidationResult.fail("REWRITE_UNCHANGED");
			}
			int chars = CoverChecks.charCount(text);
			if (chars > (int) (question.limit() * LENGTH_SLACK)) {
				return ValidationResult.fail("LENGTH_EXCEEDED");
			}
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("no", i + 1);
			item.put("question", question.question());
			item.put("limit", question.limit());
			item.put("text", text);
			item.put("charCount", chars);
			item.put("overBy", Math.max(0, chars - question.limit()));
			item.put("unsupportedSkills", input.skillTerms().isEmpty() ? List.of()
					: SkillMentions.unsupported(text, input.sources().get(i), input.skillTerms()));
			item.put("isTrimmed", !text.equals(full));
			answers.add(item);
		}

		Map<String, Object> body = new LinkedHashMap<>();
		body.put("kind", "REWRITE");
		body.put("postingId", input.postingId());
		body.put("requestHash", input.requestHash());
		body.put("answers", answers);
		body.put("promptVersion", CoverRewritePrompt.VERSION);
		return new ValidationResult(body, null);
	}

	/**
	 * 문항을 글 첫머리에 되풀이한 것(12/23 실제 호출)을 뗀다. "지원 동기는 …"처럼 글이 같은 말로 시작할 수도 있어서,
	 * 문항이 문장부호로 끝나거나 바로 줄이 바뀔 때만 뗀다.
	 */
	private static String withoutQuestion(String text, String question) {
		if (!text.startsWith(question)) {
			return text;
		}
		String rest = text.substring(question.length());
		return question.matches("(?s).*[.?!]") || rest.isEmpty() || rest.startsWith("\n") ? rest.strip() : text;
	}

	/** 입력에 없는 숫자가 든 문장만 뺀다. 문단 나눔은 그대로 둔다. */
	private static String withoutUnknownNumbers(String text, CoverRewritePrompt.Input input) {
		if (!CoverChecks.hasUnknownNumber(text, input.allowedNumbers())) {
			return text;
		}
		return Arrays.stream(text.split("\\n+"))
				.map(line -> Arrays.stream(line.split("(?<=[.!?])\\s+"))
						.filter(sentence -> !CoverChecks.hasUnknownNumber(sentence, input.allowedNumbers()))
						.collect(Collectors.joining(" ")))
				.filter(line -> !line.isBlank()).collect(Collectors.joining("\n\n"));
	}

}
