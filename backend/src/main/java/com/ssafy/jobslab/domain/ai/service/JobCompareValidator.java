package com.ssafy.jobslab.domain.ai.service;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import com.ssafy.jobslab.domain.ai.service.JobComparePrompt.Aspect;
import com.ssafy.jobslab.domain.ai.service.JobComparePrompt.Evidence;
import com.ssafy.jobslab.domain.ai.service.JobCompareContext.RoleRef;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * D4 직무 비교 응답 검사 (job-compare-v1). 실제 모델 호출 15번으로 다듬은 규칙이다.
 * <ul>
 * <li>구조: 항목 3개(WORK·COMPETENCY·POSTING 순서), 항목마다 a·b 의 문장(120자 이하)과 근거 id 1~3개</li>
 * <li>근거: 그 직무 입력의 id 만 허용한다. 다른 직무에만 있는 id 는 WRONG_ROLE_EVIDENCE, 입력에 없으면 UNKNOWN_EVIDENCE.
 * 두 직무에 모두 있는 id(같은 능력단위)는 양쪽에 써도 된다. POSTING 은 REQ- 근거가 하나 이상이어야 한다</li>
 * <li>문장에 적은 공고 기술 이름(REQ 의 title)마다 인용한 근거의 이름·본문에 그 이름이 있어야 한다(UNCITED_SKILL)</li>
 * <li>입력에 없는 숫자(NEW_NUMBER), 순위·추천 말(RANKING), 존댓말이 아닌 끝맺음(NOT_POLITE), 공고의 회사 이름(COMPANY_NAME),
 * 경력 연차(CAREER)는 summary·문장·uncertainties 모두에서 막는다</li>
 * <li>근거 문장을 25자 넘게 그대로 옮기면 COPIED (기술 이름은 한 글자로 가린 뒤 잰다)</li>
 * <li>uncertainties 는 2개 이하이고 비거나 "..." 자리 표시 값이면 안 된다. summary 는 없어도 되지만 있으면 위 글 검사를 받는다</li>
 * </ul>
 * 실패하면 이유 코드를 "코드 위치 값; ..." 로 이어 돌려준다(호출 기록 칸이 255자라 200자로 자른다). 결과의 라벨·기준선·근거 원문은 입력에서 서버가 채운다.
 */
public final class JobCompareValidator {

	static final int MAX_TEXT = 120;
	static final int MAX_EVIDENCE_IDS = 3;
	static final int MAX_UNCERTAINTIES = 2;
	static final int COPY_LIMIT = 25;
	static final int MAX_ERROR = 200;
	static final String BASELINE_LABEL = "신입 기준선";

	private static final Pattern RANKING = Pattern.compile("더 (낫|좋|쉽|적합|맞|유리)|추천|가장 |보다 (낫|좋|쉽|유리)");
	private static final Pattern CAREER = Pattern.compile("\\d+\\s*년\\s*(이상|차)|경력");
	private static final Pattern SENTENCE_BREAK = Pattern.compile("(?<=[.!?])\\s+");
	private static final Pattern PLACEHOLDER = Pattern.compile("[\\s.…·]*");
	/** 회사 이름의 첫 단어로 흔해서 그것만으로는 회사를 가리키지 않는 말. */
	private static final Set<String> GENERIC_COMPANY_WORDS = Set.of("재단법인", "사단법인", "농업회사법인", "한국", "대한");

	private JobCompareValidator() {
	}

	public static ValidationResult validate(ObjectMapper objectMapper, String content, JobComparePrompt.Input input) {
		JsonNode root;
		try {
			root = content == null ? null : objectMapper.readTree(content);
		} catch (JacksonException e) {
			return ValidationResult.fail("INVALID_JSON");
		}
		if (root == null || !root.isObject()) {
			return ValidationResult.fail("INVALID_JSON");
		}
		JsonNode items = root.get("items");
		List<Aspect> aspects = input.aspects();
		if (items == null || !items.isArray() || items.size() != aspects.size()) {
			return ValidationResult.fail("ASPECTS");
		}
		for (int i = 0; i < aspects.size(); i++) {
			if (!aspects.get(i).key().equals(string(items.get(i).get("aspect")))) {
				return ValidationResult.fail("ASPECTS");
			}
		}

		List<String> issues = new ArrayList<>();
		Set<String> skillNames = skillNames(input);
		Set<BigDecimal> inputNumbers = NumericClaims.numbersInJson(objectMapper, input.inputJson());
		Map<String, String> writings = new LinkedHashMap<>(); // 글 검사를 받을 문장: 위치 → 글
		Set<String> cited = new LinkedHashSet<>();
		List<Map<String, Object>> outItems = new ArrayList<>();

		String summary = null;
		JsonNode summaryNode = root.get("summary");
		if (summaryNode != null && !summaryNode.isNull()) {
			if (summaryNode.isString()) {
				summary = string(summaryNode);
			} else {
				issues.add("INVALID_SUMMARY");
			}
		}
		if (summary != null && PLACEHOLDER.matcher(summary).matches()) {
			summary = null; // 비었거나 "..." 같은 자리 표시 값이면 요약 없이 둔다(요약은 선택 칸)
		}
		if (summary != null) {
			writings.put("summary", summary);
		}

		for (int i = 0; i < aspects.size(); i++) {
			Aspect aspect = aspects.get(i);
			JsonNode item = items.get(i);
			Map<String, Object> out = new LinkedHashMap<>();
			out.put("aspect", aspect.key());
			out.put("label", aspect.label());
			for (String key : List.of("a", "b")) {
				String tag = aspect.key() + "/" + key;
				JsonNode side = item.get(key);
				if (side == null || !side.isObject()) {
					issues.add("MISSING_SIDE " + tag);
					continue;
				}
				String text = string(side.get("text"));
				if (text == null || PLACEHOLDER.matcher(text).matches()) { // 프롬프트의 자리 표시 값 "..." 를 그대로 두면 빈 글로 본다
					issues.add("EMPTY_TEXT " + tag);
					text = null;
				} else {
					if (text.length() > MAX_TEXT) {
						issues.add("LONG_TEXT " + tag + " " + text.length());
					}
					writings.put(tag, text);
				}
				List<String> ids = ownIds(side.get("evidenceIds"), key, input, tag, issues);
				if ("POSTING".equals(aspect.key()) && !ids.isEmpty() && ids.stream().noneMatch(id -> id.startsWith("REQ-"))) {
					issues.add("NO_REQ " + tag);
				}
				if (text != null) {
					List<Evidence> evidences = ids.stream().map(id -> input.evidenceByRole().get(key).get(id)).toList();
					for (String name : skillNames) {
						if (SkillMentions.mentions(text, name) && evidences.stream()
								.noneMatch(e -> SkillMentions.mentions(e.title(), name) || SkillMentions.mentions(e.text(), name))) {
							issues.add("UNCITED_SKILL " + tag + " " + name);
						}
					}
					String masked = mask(text, skillNames);
					for (Evidence e : evidences) {
						int common = e.text() == null ? 0 : longestCommon(masked, mask(e.text(), skillNames));
						if (common >= COPY_LIMIT) {
							issues.add("COPIED " + tag + " " + common + "자");
							break;
						}
					}
				}
				cited.addAll(ids);
				Map<String, Object> sideOut = new LinkedHashMap<>();
				sideOut.put("text", text);
				sideOut.put("evidenceIds", ids);
				out.put(key, sideOut);
			}
			outItems.add(out);
		}

		List<String> uncertainties = new ArrayList<>();
		JsonNode uncertaintyNodes = root.get("uncertainties");
		if (uncertaintyNodes != null && !uncertaintyNodes.isNull()) {
			if (!uncertaintyNodes.isArray()) {
				issues.add("INVALID_UNCERTAINTIES");
			} else {
				if (uncertaintyNodes.size() > MAX_UNCERTAINTIES) {
					issues.add("TOO_MANY_UNCERTAINTIES " + uncertaintyNodes.size());
				}
				int n = 0;
				for (JsonNode u : uncertaintyNodes) {
					String text = string(u);
					if (text == null || PLACEHOLDER.matcher(text).matches()) {
						issues.add("PLACEHOLDER_UNCERTAINTY " + n);
					} else {
						uncertainties.add(text);
						writings.put("uncertainty" + n, text);
					}
					n++;
				}
			}
		}

		List<String> companyWords = companyWords(input.companies());
		writings.forEach((tag, text) -> checkWriting(tag, text, inputNumbers, companyWords, issues));

		if (!issues.isEmpty()) {
			String error = String.join("; ", issues);
			return ValidationResult.fail(error.length() <= MAX_ERROR ? error : error.substring(0, MAX_ERROR));
		}
		return new ValidationResult(body(input, summary, outItems, uncertainties, cited), null);
	}

	/** 글 하나의 공통 검사: 입력에 없는 숫자, 순위 말, 존댓말, 회사 이름, 경력 연차. */
	private static void checkWriting(String tag, String text, Set<BigDecimal> inputNumbers, List<String> companyWords,
			List<String> issues) {
		if (NumericClaims.hasUnsupportedNumber(text, inputNumbers)) {
			issues.add("NEW_NUMBER " + tag);
		}
		if (RANKING.matcher(text).find()) {
			issues.add("RANKING " + tag);
		}
		if (!polite(text)) {
			issues.add("NOT_POLITE " + tag);
		}
		for (String word : companyWords) {
			if (SkillMentions.mentions(text, word)) {
				issues.add("COMPANY_NAME " + tag + " " + word);
				break;
			}
		}
		if (CAREER.matcher(text).find()) {
			issues.add("CAREER " + tag);
		}
	}

	/**
	 * 근거 id 배열을 읽어 이 직무 입력에 있는 id 만 중복 없이 돌려준다. 개수가 1~3개가 아니거나 다른 직무·입력에 없는 id 면 issues 에 적는다.
	 */
	private static List<String> ownIds(JsonNode idNodes, String key, JobComparePrompt.Input input, String tag,
			List<String> issues) {
		List<String> ids = new ArrayList<>();
		if (idNodes == null || !idNodes.isArray() || idNodes.isEmpty() || idNodes.size() > MAX_EVIDENCE_IDS) {
			issues.add("EVIDENCE_COUNT " + tag + " " + (idNodes != null && idNodes.isArray() ? idNodes.size() : 0));
			return ids;
		}
		Set<String> own = input.allowedIds(key);
		Set<String> other = input.allowedIds("a".equals(key) ? "b" : "a");
		for (JsonNode node : idNodes) {
			String id = string(node);
			if (id != null && own.contains(id)) {
				if (!ids.contains(id)) {
					ids.add(id);
				}
			} else if (id != null && other.contains(id)) {
				issues.add("WRONG_ROLE_EVIDENCE " + tag + " " + id);
			} else {
				issues.add("UNKNOWN_EVIDENCE " + tag + " " + id);
			}
		}
		return ids;
	}

	private static Map<String, Object> body(JobComparePrompt.Input input, String summary, List<Map<String, Object>> items,
			List<String> uncertainties, Set<String> cited) {
		Map<String, Object> body = new LinkedHashMap<>();
		List<Map<String, Object>> roles = new ArrayList<>();
		for (RoleRef r : input.jobRoles()) {
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("key", r.key());
			m.put("id", r.id());
			m.put("name", r.name());
			roles.add(m);
		}
		body.put("jobRoles", roles);
		if (summary != null) {
			body.put("summary", summary);
		}
		body.put("items", items);
		body.put("uncertainties", uncertainties);

		Map<String, Object> baseline = new LinkedHashMap<>();
		baseline.put("label", BASELINE_LABEL);
		Set<String> shown = new LinkedHashSet<>(cited);
		for (String key : List.of("a", "b")) {
			List<String> ids = input.evidenceByRole().getOrDefault(key, Map.of()).values().stream()
					.filter(e -> "BASE".equals(e.type())).map(Evidence::id).toList();
			baseline.put(key, ids);
			shown.addAll(ids);
		}
		body.put("baseline", baseline);

		Map<String, Object> evidence = new LinkedHashMap<>();
		for (String id : shown) {
			Evidence e = input.evidenceByRole().values().stream().map(m -> m.get(id)).filter(java.util.Objects::nonNull)
					.findFirst().orElseThrow();
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("type", e.type());
			m.put("title", title(e));
			m.put("text", e.text() == null ? "" : e.text());
			evidence.put(id, m);
		}
		body.put("evidence", evidence);
		return body;
	}

	/** 근거 이름. REQ 는 기술 이름이고 없으면 필수·우대 라벨, NCS·BASE 는 능력단위 이름이다. */
	private static String title(Evidence e) {
		if (e.title() != null && !e.title().isBlank()) {
			return e.title();
		}
		return switch (e.type()) {
			case "REQ" -> "REQUIRED".equals(e.requirementType()) ? "필수 요구"
					: "PREFERRED".equals(e.requirementType()) ? "우대 요구" : "공고 요구";
			case "BASE" -> "기준선 항목";
			default -> "직무 표준";
		};
	}

	/** 두 직무 입력의 REQ 근거 title 은 기술 이름이다. */
	private static Set<String> skillNames(JobComparePrompt.Input input) {
		Set<String> names = new LinkedHashSet<>();
		for (Map<String, Evidence> evidence : input.evidenceByRole().values()) {
			for (Evidence e : evidence.values()) {
				if ("REQ".equals(e.type()) && e.title() != null && !e.title().isBlank()) {
					names.add(e.title().strip());
				}
			}
		}
		return names;
	}

	/**
	 * 회사 이름 전체와, "(주)"·"주식회사" 같은 말을 뗀 이름, 그 첫 단어(2자 이상)를 검사할 말로 모은다. 시험용 이름("테스트")과
	 * 그것만으로는 회사를 가리키지 않는 말(한국·대한 등)은 뺀다.
	 */
	static List<String> companyWords(Set<String> companies) {
		Set<String> words = new LinkedHashSet<>();
		for (String company : companies) {
			if (company == null || company.isBlank() || company.contains("테스트")) {
				continue;
			}
			String name = company.strip();
			String cleaned = name.replace("(주)", "").replace("㈜", "").replace("주식회사", "").replace("유한회사", "").strip();
			for (String word : List.of(name, cleaned, cleaned.isEmpty() ? "" : cleaned.split("\s+")[0])) {
				if (word.length() >= 2 && !GENERIC_COMPANY_WORDS.contains(word)) {
					words.add(word);
				}
			}
		}
		return List.copyOf(words);
	}

	/** 모든 문장이 "요" 나 "니다" 로 끝나는지(끝의 . ! ? 는 뺀다). */
	static boolean polite(String text) {
		for (String sentence : SENTENCE_BREAK.split(text.strip())) {
			int end = sentence.length();
			while (end > 0 && (Character.isWhitespace(sentence.charAt(end - 1)) || ".!?".indexOf(sentence.charAt(end - 1)) >= 0)) {
				end--;
			}
			String s = sentence.substring(0, end);
			if (!s.isEmpty() && !(s.endsWith("요") || s.endsWith("니다"))) {
				return false;
			}
		}
		return true;
	}

	/** 기술 이름(긴 것부터)을 대소문자 가리지 않고 한 글자(§)로 바꾼다. */
	static String mask(String text, Set<String> names) {
		String out = text;
		for (String name : names.stream().sorted((x, y) -> y.length() - x.length()).toList()) {
			out = Pattern.compile(Pattern.quote(name), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE).matcher(out)
					.replaceAll("§");
		}
		return out;
	}

	/** 가장 긴 공통 부분 문자열의 길이. */
	static int longestCommon(String a, String b) {
		int best = 0;
		int[] prev = new int[b.length() + 1];
		for (int i = 1; i <= a.length(); i++) {
			int[] cur = new int[b.length() + 1];
			for (int j = 1; j <= b.length(); j++) {
				if (a.charAt(i - 1) == b.charAt(j - 1)) {
					cur[j] = prev[j - 1] + 1;
					best = Math.max(best, cur[j]);
				}
			}
			prev = cur;
		}
		return best;
	}

	private static String string(JsonNode node) {
		return node == null || !node.isString() ? null : node.asString().strip();
	}

}
