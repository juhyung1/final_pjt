package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * S-35 C2 자소서 첨삭 응답 검사 (cover-review-v4).
 * AI 가 쓴 것 중 화면에 보일 수 없는 조각만 버리고, 전체 실패는 진단이 없을 때(INVALID_DIAGNOSIS, INVALID_JSON)만 한다.
 * v3 까지는 조각 하나가 틀려도 전체를 실패로 돌려서, 12/23 실제 호출에서 첨삭 대부분이 버려졌다.
 * <ul>
 * <li>빠진 요구는 서버가 정한 목록을 그대로 쓰고, 모델은 요구마다 문장만 쓴다. 목록에 없는 요구의 문장은 버린다.</li>
 * <li>근거 없는 주장은 인용(quote)이 그 문항의 사용자 글에 그대로 있을 때만 남긴다(공백 차이는 허용). 연결한 경험은 입력에 준 것만 남긴다.</li>
 * <li>고칠 제안은 원문이 글에 글자 그대로 있고 조언이 아닐 때만 남긴다.</li>
 * <li>숫자는 사람이 읽는 입력 텍스트(사용자의 글 포함)에 있는 수 값만 허용한다. 지어낸 숫자가 있는 문장은 어디서든 버린다.</li>
 * <li>구조 진단은 모델이 모든 항목을 쓰고 서버가 문항 유형에 맞는 것만 고른다. 되묻는 질문이 없으면 정해 둔 질문(CoverGuide)을 쓴다.</li>
 * <li>"근거가 없다"는 판단 자체는 모델의 의견이라 서버가 옳고 그름을 확인하지 못한다. 서버는 인용이 실제 글에 있는지만 확인한다.</li>
 * </ul>
 */
public final class CoverReviewValidator {

	static final int MIN_QUOTE_CHARS = 4;
	static final int MAX_CLAIMS_PER_ANSWER = 5;
	static final int MAX_SUGGESTIONS_PER_ANSWER = 2;
	static final int MAX_TEXT = 300;
	static final int MIN_CHECKS = 3;
	/** 고친 문장이 아니라 지원자에게 하는 부탁이나 조언으로 끝나는 글. */
	private static final Pattern ADVICE = Pattern.compile("(주세요|(?<!안녕)하세요|보세요|바랍니다|필요합니다|좋겠습니다|좋습니다|말씀드리겠습니다|설명하겠습니다)[.!]*$");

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

		int size = input.questions().size();
		Map<Long, String> notes = new HashMap<>();
		for (JsonNode n : list(root.get("missingNotes"))) {
			String id = CoverChecks.text(n.get("requirementId"));
			long requirementId = id != null && id.startsWith("REQ-") && id.substring(4).matches("\\d{1,18}")
					? Long.parseLong(id.substring(4)) : -1;
			String note = usable(n.get("text"), input);
			if (note != null && input.missing().stream().anyMatch(m -> m.requirementId() == requirementId)) {
				notes.putIfAbsent(requirementId, note);
			}
		}

		List<List<Map<String, Object>>> claims = emptyLists(size);
		for (JsonNode c : list(root.get("unsupportedClaims"))) {
			int no = questionNo(c, size);
			String quote = no < 1 ? null : quoteOf(CoverChecks.text(c.get("quote")), input.questions().get(no - 1).text());
			String reason = usable(c.get("reason"), input);
			if (quote == null || reason == null) {
				continue;
			}
			List<Map<String, Object>> list = claims.get(no - 1);
			if (list.size() < MAX_CLAIMS_PER_ANSWER) {
				Map<String, Object> item = new LinkedHashMap<>();
				item.put("quote", quote);
				item.put("reason", reason);
				item.put("experiences", knownExperiences(c.get("experienceIds"), input));
				list.add(item);
			}
		}

		List<List<Map<String, String>>> suggestions = new ArrayList<>();
		for (int i = 0; i < size; i++) {
			suggestions.add(new ArrayList<>());
		}
		for (JsonNode s : list(root.get("suggestions"))) {
			int no = questionNo(s, size);
			String text = usable(s.get("text"), input);
			String quote = s.hasNonNull("quote") && s.get("quote").isString() ? s.get("quote").asString() : null;
			if (no < 1 || text == null || quote == null || quote.isBlank() || ADVICE.matcher(text).find()) {
				continue;
			}
			String answer = input.questions().get(no - 1).text();
			List<Map<String, String>> list = suggestions.get(no - 1);
			if (list.size() < MAX_SUGGESTIONS_PER_ANSWER && answer.contains(quote)
					&& CoverChecks.charCount(quote) >= Math.min(MIN_QUOTE_CHARS, CoverChecks.charCount(answer))) {
				list.add(Map.of("quote", quote, "text", text));
			}
		}

		Map<Integer, Map<String, Object>> diagnosis = new HashMap<>();
		for (JsonNode d : list(root.get("diagnosis"))) {
			int no = questionNo(d, size);
			Map<String, Object> item = no < 1 ? null : readDiagnosis(d, input.questions().get(no - 1).text(), input);
			if (item != null) {
				diagnosis.putIfAbsent(no, item);
			}
		}
		if (diagnosis.size() != size) {
			return ValidationResult.fail("INVALID_DIAGNOSIS");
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
			item.putAll(diagnosis.get(i + 1)); // questionType, checks, material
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

	/**
	 * 문항 하나의 구조 진단 {questionType, questionTypeLabel, checks, material}. 상태를 읽을 수 없는 항목은 빼고, 질문이 없거나 쓸 수 없으면
	 * 정해 둔 질문으로 묻는다. 읽은 항목이 {@value #MIN_CHECKS}개보다 적으면 진단이라고 할 수 없어 null.
	 */
	private static Map<String, Object> readDiagnosis(JsonNode d, String answer, CoverReviewPrompt.Input input) {
		JsonNode nodes = d.get("checks");
		if (nodes == null || !nodes.isObject()) {
			return null;
		}
		CoverGuide.QuestionType found = CoverGuide.find(CoverGuide.QuestionType.class, CoverChecks.text(d.get("questionType")));
		CoverGuide.QuestionType type = found == null ? CoverGuide.QuestionType.OTHER : found;
		List<Map<String, Object>> checks = new ArrayList<>();
		for (CoverGuide.Check key : type.checks()) {
			JsonNode n = nodes.get(key.name());
			CoverGuide.Status status = n == null ? null
					: CoverGuide.find(CoverGuide.Status.class, CoverChecks.text(n.get("status")));
			if (status == null) {
				continue;
			}
			String question = usable(n.get("question"), input);
			String quote = status == CoverGuide.Status.MISSING ? null : quoteOf(CoverChecks.text(n.get("quote")), answer);
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("key", key.name());
			item.put("label", key.label);
			item.put("status", status.name());
			item.put("quote", quote);
			item.put("comment", usable(n.get("comment"), input));
			item.put("question", status == CoverGuide.Status.GOOD ? null : question == null ? key.question : question);
			item.put("hint", key.hint);
			checks.add(item);
		}
		if (checks.size() < MIN_CHECKS) {
			return null;
		}
		Map<String, Object> out = new LinkedHashMap<>();
		out.put("questionType", type.name());
		out.put("questionTypeLabel", type.label);
		out.put("checks", checks);
		out.put("material", readMaterial(d.get("material"), input));
		return out;
	}

	/** 이 문항에 더 맞는 내 경험(선택). 입력에 없는 경험이거나 이유를 쓸 수 없으면 null. */
	private static Map<String, Object> readMaterial(JsonNode node, CoverReviewPrompt.Input input) {
		String id = node == null || !node.isObject() ? null : CoverChecks.text(node.get("experienceId"));
		String title = id == null ? null : input.experienceTitles().get(id);
		String reason = title == null ? null : usable(node.get("reason"), input);
		if (reason == null) {
			return null;
		}
		Map<String, Object> material = new LinkedHashMap<>();
		material.put("experience", Map.of("id", Long.parseLong(id.substring(id.indexOf('-') + 1)), "name", title));
		material.put("reason", reason);
		return material;
	}

	private static Iterable<JsonNode> list(JsonNode node) {
		return node != null && node.isArray() ? node : List.of();
	}

	/** 문항 번호. 문항이 하나면 AI 가 제안 순번을 적어도(12/08·12/23 실제 호출) 그 문항이다. 범위 밖이면 -1. */
	private static int questionNo(JsonNode node, int size) {
		int no = size == 1 ? 1 : CoverChecks.number(node.get("no"));
		return no > size ? -1 : no;
	}

	/** 화면에 보일 수 있는 문장. 비었거나 지어낸 숫자가 있으면 null. */
	private static String usable(JsonNode node, CoverReviewPrompt.Input input) {
		String text = cut(CoverChecks.text(node));
		return text == null || CoverChecks.hasUnknownNumber(text, input.allowedNumbers()) ? null : text;
	}

	/**
	 * 인용이 가리키는 사용자 글의 원문. 비교할 때만 줄바꿈·공백 차이를 넘기고, 화면이 글자 그대로 찾아 칠하므로 글에 있는 대로 돌려준다.
	 * 너무 짧거나 글에 없으면 null.
	 */
	private static String quoteOf(String quote, String answer) {
		String squashed = quote == null ? "" : CoverChecks.squash(quote);
		if (CoverChecks.charCount(squashed) < MIN_QUOTE_CHARS) {
			return null;
		}
		String words = Arrays.stream(squashed.split(" ")).map(Pattern::quote).collect(Collectors.joining("\\s+"));
		Matcher found = Pattern.compile(words).matcher(answer);
		return found.find() ? found.group() : null;
	}

	/** 입력에 있는 경험만 남긴다. */
	private static List<Map<String, Object>> knownExperiences(JsonNode ids, CoverReviewPrompt.Input input) {
		List<Map<String, Object>> out = new ArrayList<>();
		for (JsonNode id : list(ids)) {
			String key = CoverChecks.text(id);
			if (key != null && input.experienceTitles().containsKey(key)) {
				out.add(Map.of("id", Long.parseLong(key.substring(key.indexOf('-') + 1)), "name", input.experienceTitles().get(key)));
			}
		}
		return out;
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
