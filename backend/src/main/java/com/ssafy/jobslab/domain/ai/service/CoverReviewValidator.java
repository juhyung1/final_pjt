package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * S-35 C2 자소서 첨삭 응답 검사 (cover-review-v3).
 * <ul>
 * <li>빠진 요구는 서버가 정한 목록을 그대로 쓰고, 모델은 요구마다 문장만 쓴다. 목록에 없는 요구 id 는 UNKNOWN_MISSING_REQUIREMENT.</li>
 * <li>근거 없는 주장의 인용(quote)은 그 문항의 사용자 글에 공백을 한 칸으로 줄인 뒤 그대로 들어 있어야 한다 (QUOTE_NOT_IN_TEXT).
 * 모델이 문장을 바꿔 쓰거나 지어내면 실패하고 1회 다시 부른다.</li>
 * <li>연결할 경험 id 는 입력에 준 EXP- 만 허용한다 (UNKNOWN_EVIDENCE_ID).</li>
 * <li>설명·제안에 나오는 숫자는 사람이 읽는 입력 텍스트(사용자의 글 포함)에 있는 수 값만 허용한다 (NUMBER_NOT_IN_INPUT).</li>
 * <li>"근거가 없다"는 판단 자체는 모델의 의견이라 서버가 옳고 그름을 확인하지 못한다. 서버는 인용이 실제 글에 있는지만 확인한다.</li>
 * </ul>
 */
public final class CoverReviewValidator {

	static final int MIN_QUOTE_CHARS = 4;
	static final int MAX_CLAIMS_PER_ANSWER = 5;
	static final int MAX_SUGGESTIONS_PER_ANSWER = 3;
	static final int MAX_TEXT = 300;

	private CoverReviewValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, CoverReviewPrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return ValidationResult.fail("INVALID_JSON");
		}

		Map<Long, String> notes = new HashMap<>();
		JsonNode noteNodes = root.get("missingNotes");
		if (noteNodes != null && !noteNodes.isArray()) {
			return ValidationResult.fail("INVALID_MISSING_NOTES");
		}
		if (noteNodes != null) {
			for (JsonNode n : noteNodes) {
				String id = CoverChecks.text(n.get("requirementId"));
				long requirementId = id != null && id.startsWith("REQ-") && id.substring(4).matches("\\d{1,18}")
						? Long.parseLong(id.substring(4)) : -1;
				if (input.missing().stream().noneMatch(m -> m.requirementId() == requirementId)) {
					return ValidationResult.fail("UNKNOWN_MISSING_REQUIREMENT");
				}
				String note = cut(CoverChecks.text(n.get("text")));
				if (note != null) {
					if (CoverChecks.hasUnknownNumber(note, input.allowedNumbers())) {
						return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
					}
					notes.putIfAbsent(requirementId, note);
				}
			}
		}

		List<List<Map<String, Object>>> claims = emptyLists(input.questions().size());
		JsonNode claimNodes = root.get("unsupportedClaims");
		if (claimNodes != null && !claimNodes.isArray()) {
			return ValidationResult.fail("INVALID_CLAIMS");
		}
		if (claimNodes != null) {
			for (JsonNode c : claimNodes) {
				int no = CoverChecks.number(c.get("no"));
				if (no < 1 || no > input.questions().size()) {
					return ValidationResult.fail("INVALID_CLAIMS");
				}
				String quote = CoverChecks.text(c.get("quote"));
				String reason = cut(CoverChecks.text(c.get("reason")));
				if (quote == null || reason == null) {
					return ValidationResult.fail("INVALID_CLAIMS");
				}
				String squashed = CoverChecks.squash(quote);
				if (CoverChecks.charCount(squashed) < MIN_QUOTE_CHARS
						|| !CoverChecks.squash(input.questions().get(no - 1).text()).contains(squashed)) {
					return ValidationResult.fail("QUOTE_NOT_IN_TEXT");
				}
				List<Map<String, Object>> experiences = new ArrayList<>();
				String error = CoverChecks.refs(c.get("experienceIds"), input.experienceTitles(), experiences);
				if (error != null) {
					return ValidationResult.fail(error);
				}
				if (CoverChecks.hasUnknownNumber(reason, input.allowedNumbers())) {
					return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
				}
				List<Map<String, Object>> list = claims.get(no - 1);
				if (list.size() < MAX_CLAIMS_PER_ANSWER) {
					Map<String, Object> item = new LinkedHashMap<>();
					item.put("quote", squashed);
					item.put("reason", reason);
					item.put("experiences", experiences);
					list.add(item);
				}
			}
		}

		List<List<Map<String, String>>> suggestions = new ArrayList<>();
		for (int i = 0; i < input.questions().size(); i++) {
			suggestions.add(new ArrayList<>());
		}
		JsonNode suggestionNodes = root.get("suggestions");
		if (suggestionNodes == null || !suggestionNodes.isArray()) {
			return ValidationResult.fail("INVALID_SUGGESTIONS");
		}
		for (JsonNode s : suggestionNodes) {
			int no = CoverChecks.number(s.get("no"));
			String text = cut(CoverChecks.text(s.get("text")));
			String quote = s.hasNonNull("quote") && s.get("quote").isString() ? s.get("quote").asString() : null;
			if (no < 1 || no > input.questions().size() || text == null) {
				return ValidationResult.fail("INVALID_SUGGESTIONS");
			}
			int minimumQuote = Math.min(MIN_QUOTE_CHARS, CoverChecks.charCount(input.questions().get(no - 1).text()));
			if (quote == null || quote.isBlank() || CoverChecks.charCount(quote) < minimumQuote
					|| !input.questions().get(no - 1).text().contains(quote)) {
				return ValidationResult.fail("QUOTE_NOT_IN_TEXT");
			}
			if (CoverChecks.hasUnknownNumber(text, input.allowedNumbers())) {
				return ValidationResult.fail("NUMBER_NOT_IN_INPUT");
			}
			List<Map<String, String>> list = suggestions.get(no - 1);
			if (list.size() < MAX_SUGGESTIONS_PER_ANSWER) {
				list.add(Map.of("quote", quote, "text", text));
			}
		}
		// 프롬프트는 문항마다 제안 1~3개를 요구한다. 전체 개수만 보면 1번에만 제안이 있어도 통과해
		// 나머지 문항의 "고칠 제안"이 빈 채로 성공 저장되므로, 문항마다 하나 이상인지 본다.
		for (List<Map<String, String>> list : suggestions) {
			if (list.isEmpty()) {
				return ValidationResult.fail("INVALID_SUGGESTIONS");
			}
		}

		List<Map<String, Object>> missing = new ArrayList<>();
		for (CoverReviewPrompt.Missing m : input.missing()) {
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("requirementId", m.requirementId());
			item.put("name", m.name());
			item.put("competencyName", m.competencyName());
			item.put("requirementType", m.requirementType());
			item.put("hasExperience", m.hasExperience());
			item.put("sentence", notes.get(m.requirementId()));
			missing.add(item);
		}
		List<Map<String, Object>> answers = new ArrayList<>();
		for (int i = 0; i < input.questions().size(); i++) {
			CoverQuestion q = input.questions().get(i);
			int chars = CoverChecks.charCount(q.text());
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("no", i + 1);
			item.put("question", q.question());
			item.put("limit", q.limit());
			item.put("text", q.text()); // 첨삭한 글. 알림으로 결과를 다시 열 때 화면이 글 칸을 복원한다
			item.put("charCount", chars);
			item.put("overBy", Math.max(0, chars - q.limit()));
			item.put("claims", claims.get(i));
			item.put("suggestions", suggestions.get(i).stream().map(s -> s.get("text")).toList());
			item.put("suggestionEdits", suggestions.get(i));
			answers.add(item);
		}

		Map<String, Object> body = new LinkedHashMap<>();
		body.put("kind", "REVIEW");
		body.put("postingId", input.postingId());
		body.put("requestHash", input.requestHash());
		body.put("missing", missing);
		body.put("answers", answers);
		body.put("promptVersion", CoverReviewPrompt.VERSION);
		return new ValidationResult(body, null);
	}

	private static List<List<Map<String, Object>>> emptyLists(int n) {
		List<List<Map<String, Object>>> out = new ArrayList<>();
		for (int i = 0; i < n; i++) {
			out.add(new ArrayList<>());
		}
		return out;
	}

	private static String cut(String text) {
		if (text == null) {
			return null;
		}
		return text.length() <= MAX_TEXT ? text : text.substring(0, MAX_TEXT) + "…";
	}

}
