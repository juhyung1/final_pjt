package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.service.JobComparePrompt.Aspect;
import com.ssafy.jobslab.domain.ai.service.JobComparePrompt.Evidence;
import com.ssafy.jobslab.domain.ai.service.JobCompareContext.RoleRef;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 직무 비교 응답 검사기(job-compare-v1) 규칙별 단위 테스트. DB 없이 입력을 직접 만든다. */
class JobCompareValidatorTest {

	static final ObjectMapper OM = new ObjectMapper();
	static final String E_COPY = "서버 프로그램의 구조를 설계하고 구현하며 시험하는 능력단위";

	// a: NCS-1, NCS-9(두 직무가 같이 가짐), BASE-2, REQ-3(Java), REQ-4(JavaScript)  b: NCS-9, BASE-12, REQ-13(Python)
	final JobComparePrompt.Input input = input(Set.of("우아한형제들", "카카오 모빌리티", "테스트 회사"));

	@Test
	void 올바른_응답은_통과하고_결과가_계약_모양으로_조립된다() {
		ValidationResult r = validate(good());

		assertThat(r.ok()).as(r.error()).isTrue();
		JsonNode body = OM.valueToTree(r.body());
		assertThat(body.get("jobRoles").get(0).get("key").asText()).isEqualTo("a");
		assertThat(body.get("jobRoles").get(0).get("id").asLong()).isEqualTo(11);
		assertThat(body.get("jobRoles").get(1).get("name").asText()).isEqualTo("데이터 분석가");
		assertThat(body.get("summary").asText()).startsWith("백엔드는");
		assertThat(body.get("items")).hasSize(3);
		assertThat(body.get("items").get(0).get("aspect").asText()).isEqualTo("WORK");
		assertThat(body.get("items").get(0).get("label").asText()).isEqualTo("하는 일");
		assertThat(body.get("items").get(2).get("label").asText()).isEqualTo("공고가 요구하는 것");
		assertThat(body.get("items").get(2).get("a").get("evidenceIds").get(0).asText()).isEqualTo("REQ-3");
		assertThat(body.get("uncertainties")).isEmpty();
		assertThat(body.get("baseline").get("label").asText()).isEqualTo("신입 기준선");
		assertThat(body.get("baseline").get("a")).extracting(JsonNode::asText).containsExactly("BASE-2");
		assertThat(body.get("baseline").get("b")).extracting(JsonNode::asText).containsExactly("BASE-12");
		JsonNode evidence = body.get("evidence");
		assertThat(evidence.propertyNames()).containsExactlyInAnyOrder("NCS-1", "NCS-9", "BASE-2", "BASE-12", "REQ-3",
				"REQ-13");
		assertThat(evidence.get("REQ-3").get("title").asText()).isEqualTo("Java");
		assertThat(evidence.get("REQ-3").get("type").asText()).isEqualTo("REQ");
		assertThat(evidence.get("NCS-1").get("text").asText()).isEqualTo(E_COPY);
	}

	@Test
	void 요약이_없거나_비어_있어도_통과하고_결과에는_summary_칸이_없다() {
		assertThat(validate(good().replaceAll("\"summary\":\"[^\"]*\",", "")).body()).doesNotContainKey("summary");
		ValidationResult blank = validate(good().replaceAll("\"summary\":\"[^\"]*\"", "\"summary\":\"  \""));
		assertThat(blank.ok()).isTrue();
		assertThat(blank.body()).doesNotContainKey("summary");
		ValidationResult dots = validate(good().replaceAll("\"summary\":\"[^\"]*\"", "\"summary\":\"...\""));
		assertThat(dots.ok()).isTrue();
		assertThat(dots.body()).doesNotContainKey("summary");
	}

	@Test
	void 두_직무가_같이_가진_근거_id는_양쪽에_써도_된다() {
		ValidationResult r = validate(good().replace("[\"NCS-1\"]", "[\"NCS-9\"]"));
		assertThat(r.ok()).as(r.error()).isTrue();
	}

	@Test
	void 다른_직무의_근거면_WRONG_ROLE_EVIDENCE_입력에_없으면_UNKNOWN_EVIDENCE() {
		assertThat(validate(good().replace("[\"BASE-2\"]", "[\"BASE-12\"]")).error())
				.contains("WRONG_ROLE_EVIDENCE COMPETENCY/a BASE-12");
		assertThat(validate(good().replace("[\"NCS-1\"]", "[\"NCS-777\"]")).error())
				.contains("UNKNOWN_EVIDENCE WORK/a NCS-777").doesNotContain("WRONG_ROLE");
	}

	@Test
	void 항목이_빠졌거나_순서가_다르거나_JSON이_아니면_실패() {
		assertThat(validate(good().replaceAll(",\\{\"aspect\":\"POSTING\".*\\}\\],", "],")).error()).isEqualTo("ASPECTS");
		assertThat(validate(good().replace("\"WORK\"", "\"X\"").replace("\"COMPETENCY\"", "\"WORK\"")
				.replace("\"X\"", "\"COMPETENCY\"")).error()).isEqualTo("ASPECTS");
		assertThat(validate("그냥 글이에요").error()).isEqualTo("INVALID_JSON");
		assertThat(validate("[1]").error()).isEqualTo("INVALID_JSON");
	}

	@Test
	void 문장_근거_개수_길이를_검사한다() {
		assertThat(validate(good().replace("\"evidenceIds\":[\"NCS-1\"]", "\"evidenceIds\":[]")).error())
				.contains("EVIDENCE_COUNT WORK/a 0");
		assertThat(validate(good().replace("[\"NCS-1\"]", "[\"NCS-1\",\"NCS-9\",\"BASE-2\",\"BASE-2\"]")).error())
				.contains("EVIDENCE_COUNT WORK/a 4");
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "가".repeat(120) + "요")).error())
				.contains("LONG_TEXT WORK/a 121");
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", " ")).error()).contains("EMPTY_TEXT WORK/a");
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "...")).error()).contains("EMPTY_TEXT WORK/a");
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "…")).error()).contains("EMPTY_TEXT WORK/a");
	}

	@Test
	void POSTING_문장은_REQ_근거가_하나_있어야_한다() {
		assertThat(validate(good().replace("[\"REQ-3\"]", "[\"NCS-1\"]")).error())
				.contains("NO_REQ POSTING/a");
		assertThat(validate(good().replace("[\"REQ-3\"]", "[\"NCS-1\",\"REQ-3\"]")).ok()).isTrue();
	}

	@Test
	void 인용하지_않은_기술_이름은_UNCITED_SKILL이고_Java는_JavaScript_안에서_찾지_않는다() {
		// Java 를 쓰고 NCS 만 인용
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "Java 로 서버를 짜요.")).error())
				.isEqualTo("UNCITED_SKILL WORK/a Java");
		// JavaScript 를 쓰면서 Java 만 인용한 REQ-3 에는 JavaScript 가 없다: Java 는 걸리지 않고 JavaScript 만 걸린다
		assertThat(validate(good().replace("Java 로 서버를 만드는 경험을 찾아요.", "JavaScript 로 화면을 만드는 경험을 찾아요.")).error())
				.isEqualTo("UNCITED_SKILL POSTING/a JavaScript");
		// JavaScript 를 인용하면 통과, 대소문자는 가리지 않는다
		ValidationResult ok = validate(good().replace("Java 로 서버를 만드는 경험을 찾아요.", "javascript 로 화면을 만드는 경험을 찾아요.")
				.replace("[\"REQ-3\"]", "[\"REQ-4\"]"));
		assertThat(ok.ok()).as(ok.error()).isTrue();
		// 근거 본문에만 이름이 있어도 인용한 것으로 본다 (NCS-9 본문에 Python 이 있다)
		ValidationResult byText = validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "Python 으로 서버를 짜요.")
				.replace("[\"NCS-1\"]", "[\"NCS-1\",\"NCS-9\"]"));
		assertThat(byText.ok()).as(byText.error()).isTrue();
	}

	@Test
	void 입력에_없는_숫자는_NEW_NUMBER() {
		assertThat(validate(good().replace("백엔드는", "3가지 점에서 백엔드는")).error()).contains("NEW_NUMBER summary");
		assertThat(validate(good().replace("\"uncertainties\":[]", "\"uncertainties\":[\"자료가 77건뿐이에요.\"]")).error())
				.contains("NEW_NUMBER uncertainty0");
		// 입력에 있는 숫자(근거 본문의 25)는 쓸 수 있다
		assertThat(validate(good().replace("백엔드는", "25 개 중에서 백엔드는")).ok()).isTrue();
	}

	@Test
	void 순위_추천_말은_RANKING() {
		assertThat(validate(good().replace("자료를 담는 표를 설계하는 일을 해요.", "백엔드가 더 좋아요.")).error())
				.contains("RANKING COMPETENCY/a");
		assertThat(validate(good().replace("백엔드는", "초보에게 추천해요. 백엔드는")).error()).contains("RANKING summary");
		assertThat(validate(good().replace("자료를 담는 표를 설계하는 일을 해요.", "가장 넓은 일을 해요.")).error())
				.contains("RANKING COMPETENCY/a");
	}

	@Test
	void 존댓말로_끝나지_않는_문장은_NOT_POLITE() {
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "서버를 만든다.")).error())
				.contains("NOT_POLITE WORK/a");
		// 문장이 둘이면 둘 다 존댓말이어야 한다
		assertThat(validate(good().replace("백엔드는", "서버를 만들어요. 데이터는 본다. 백엔드는")).error())
				.contains("NOT_POLITE summary");
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "서버를 만듭니다. 화면도 봐요!")).ok()).isTrue();
		assertThat(JobCompareValidator.polite("끝나요...")).isTrue();
		assertThat(JobCompareValidator.polite("끝난다")).isFalse();
	}

	@Test
	void 공고의_회사_이름과_첫_단어는_COMPANY_NAME이고_테스트용_이름은_무시한다() {
		assertThat(validate(good().replace("서버가 돌아가는", "우아한형제들 서버가 돌아가는")).error()).contains("COMPANY_NAME WORK/a 우아한형제들");
		assertThat(validate(good().replace("서버가 돌아가는", "카카오 서버가 돌아가는")).error()).contains("COMPANY_NAME WORK/a 카카오");
		assertThat(validate(good().replace("서버가 돌아가는", "테스트 서버가 돌아가는")).ok()).isTrue();
		assertThat(JobCompareValidator.companyWords(Set.of("주식회사 토스", "한국 전력", "(주)테스트", "A"))).containsExactlyInAnyOrder("주식회사 토스",
				"토스", "한국 전력");
		assertThat(JobCompareValidator.companyWords(Set.of("(주)당근"))).containsExactlyInAnyOrder("(주)당근", "당근");
	}

	@Test
	void 경력_연차_말은_CAREER() {
		assertThat(validate(good().replace("서버가 돌아가는", "경력자가 서버가 돌아가는")).error()).contains("CAREER WORK/a");
		assertThat(validate(good().replace("백엔드는", "3년 이상 쌓은 뒤 백엔드는")).error()).contains("CAREER summary");
	}

	@Test
	void 근거를_25자_넘게_그대로_옮기면_COPIED이고_기술_이름_나열은_가린_뒤_잰다() {
		assertThat(validate(good().replace("서버가 돌아가는 구조를 짜고 구현해요.", "서버 프로그램의 구조를 설계하고 구현하며 시험하는 일을 해요.")).error())
				.contains("COPIED WORK/a");
		// 이름만 나열한 문장은 가리면 짧아져서 베낀 것이 아니다 (가리지 않으면 공통 25자를 넘는다)
		String names = "Java, JavaScript, Python 을 모두 다루는 분을 찾아요";
		assertThat(JobCompareValidator.longestCommon(names, names)).isGreaterThanOrEqualTo(25);
		ValidationResult listed = JobCompareValidator.validate(OM, good().replace("Java 로 서버를 만드는 경험을 찾아요.", names),
				inputWithReqText(names));
		assertThat(listed.ok()).as(listed.error()).isTrue();
		String longer = names + " 그리고 서버 운영 경험이 있는 분을 찾아요";
		assertThat(JobCompareValidator.validate(OM, good().replace("Java 로 서버를 만드는 경험을 찾아요.", longer),
				inputWithReqText(longer)).error()).contains("COPIED POSTING/a");
	}

	@Test
	void uncertainties는_2개_이하이고_자리_표시_값이면_실패() {
		assertThat(validate(good().replace("\"uncertainties\":[]", "\"uncertainties\":[\"...\"]")).error())
				.contains("PLACEHOLDER_UNCERTAINTY 0");
		assertThat(validate(good().replace("\"uncertainties\":[]", "\"uncertainties\":[\" \"]")).error())
				.contains("PLACEHOLDER_UNCERTAINTY 0");
		assertThat(validate(good().replace("\"uncertainties\":[]",
				"\"uncertainties\":[\"가요\",\"나요\",\"다요\"]")).error()).contains("TOO_MANY_UNCERTAINTIES 3");
		ValidationResult two = validate(good().replace("\"uncertainties\":[]", "\"uncertainties\":[\"공고 근거가 적어요.\",\"기준선이 짧아요.\"]"));
		assertThat(two.ok()).isTrue();
		assertThat(OM.valueToTree(two.body()).get("uncertainties")).hasSize(2);
	}

	@Test
	void 실패_이유는_호출_기록_칸에_들어가게_200자로_자른다() {
		String error = validate(good().replace("[\"NCS-1\"]", "[\"NCS-701\"]").replace("[\"NCS-9\"]", "[\"NCS-702\"]")
				.replace("[\"BASE-2\"]", "[\"NCS-703\"]").replace("[\"BASE-12\"]", "[\"NCS-704\"]")
				.replace("[\"REQ-3\"]", "[\"NCS-705\"]").replace("[\"REQ-13\"]", "[\"NCS-706\"]")
				.replace("서버가 돌아가는 구조를 짜고 구현해요.", "가").replace("모은 자료에서 의미를 찾아내요.", "나")).error();
		assertThat(error).hasSize(JobCompareValidator.MAX_ERROR);
	}

	// ---- 도우미 ----

	ValidationResult validate(String content) {
		return JobCompareValidator.validate(OM, content, input);
	}

	String good() {
		return """
				{"summary":"백엔드는 서버를 만들고 데이터 분석가는 데이터를 살펴봐요.","items":[\
				{"aspect":"WORK","a":{"text":"서버가 돌아가는 구조를 짜고 구현해요.","evidenceIds":["NCS-1"]},\
				"b":{"text":"모은 자료에서 의미를 찾아내요.","evidenceIds":["NCS-9"]}},\
				{"aspect":"COMPETENCY","a":{"text":"자료를 담는 표를 설계하는 일을 해요.","evidenceIds":["BASE-2"]},\
				"b":{"text":"분석의 기초 요소를 익혀요.","evidenceIds":["BASE-12"]}},\
				{"aspect":"POSTING","a":{"text":"Java 로 서버를 만드는 경험을 찾아요.","evidenceIds":["REQ-3"]},\
				"b":{"text":"Python 으로 자료를 다루는 경험을 찾아요.","evidenceIds":["REQ-13"]}}],\
				"uncertainties":[]}""";
	}

	static JobComparePrompt.Input input(Set<String> companies) {
		return inputWith(companies, "Java 로 서버를 개발해 본 분");
	}

	static JobComparePrompt.Input inputWithReqText(String javaReqText) {
		return inputWith(Set.of(), javaReqText);
	}

	static JobComparePrompt.Input inputWith(Set<String> companies, String javaReqText) {
		Map<String, Evidence> a = new LinkedHashMap<>();
		put(a, new Evidence("NCS-1", "NCS", "응용SW엔지니어링", null, E_COPY));
		put(a, new Evidence("NCS-9", "NCS", "공통 단위", null, "자료를 다루는 공통 능력단위 25 개와 Python"));
		put(a, new Evidence("BASE-2", "BASE", "데이터베이스 구현", null, "테이블을 설계한다"));
		put(a, new Evidence("REQ-3", "REQ", "Java", "REQUIRED", javaReqText));
		put(a, new Evidence("REQ-4", "REQ", "JavaScript", "PREFERRED", "JavaScript 로 화면을 만들어 본 분. Spring 도 쓴다"));
		Map<String, Evidence> b = new LinkedHashMap<>();
		put(b, new Evidence("NCS-9", "NCS", "공통 단위", null, "자료를 다루는 공통 능력단위 25 개와 Python"));
		put(b, new Evidence("BASE-12", "BASE", "통계 기초", null, "표본을 이해한다"));
		put(b, new Evidence("REQ-13", "REQ", "Python", "REQUIRED", "Python 으로 자료를 다뤄 본 분"));
		Map<String, Map<String, Evidence>> byRole = new LinkedHashMap<>();
		byRole.put("a", a);
		byRole.put("b", b);
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("aspects", List.of(new Aspect("WORK", "하는 일"), new Aspect("COMPETENCY", "필요한 역량"),
				new Aspect("POSTING", "공고가 요구하는 것")));
		List<Map<String, Object>> roles = new java.util.ArrayList<>();
		for (var e : byRole.entrySet()) {
			roles.add(Map.of("key", e.getKey(), "evidence", e.getValue().values().stream().map(JobCompareValidatorTest::json).toList()));
		}
		data.put("roles", roles);
		return new JobComparePrompt.Input(OM.writeValueAsString(data),
				List.of(new RoleRef("a", 11, "백엔드 개발자"), new RoleRef("b", 12, "데이터 분석가")),
				List.of(new Aspect("WORK", "하는 일"), new Aspect("COMPETENCY", "필요한 역량"),
						new Aspect("POSTING", "공고가 요구하는 것")),
				byRole, companies, List.of());
	}

	static void put(Map<String, Evidence> map, Evidence e) {
		map.put(e.id(), e);
	}

	static Map<String, Object> json(Evidence e) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", e.id());
		m.put("type", e.type());
		m.put("title", e.title());
		m.put("text", e.text());
		return m;
	}

}
