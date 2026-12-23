package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CoverQuestion;

import tools.jackson.databind.json.JsonMapper;

/** S-35 자소서 초안·첨삭 응답 검사 (DB 없이). */
class CoverValidatorTest {

	static final JsonMapper MAPPER = JsonMapper.builder().build();

	static final Map<String, String> EXPERIENCES = Map.of("EXP-12", "회원 API 3개월 만들기");
	static final Map<String, String> REQUIREMENTS = Map.of("REQ-5", "Spring Boot");
	/** 숫자는 사람이 읽는 텍스트(경험 제목 "3개월", 한도 300)에서만 온다. EXP-12 의 12, REQ-5 의 5, 날짜 2026 은 없다. */
	static final Set<java.math.BigDecimal> NUMBERS = CoverChecks.numbersOf(List.of("회원 API 3개월 만들기", "300", "1,000"));

	/** 모델에 보낸 경험 글(제목 + 역량 이름). */
	static final Map<String, String> EXPERIENCE_TEXTS = Map.of("EXP-12", "회원 API 3개월 만들기\n서버 구현");
	/** 요구 기술 이름 → 이름과 별칭. */
	static final Map<String, List<String>> SKILLS = Map.of("Spring Boot", List.of("Spring Boot", "스프링 부트"));

	static final CoverDraftPrompt.Input DRAFT = new CoverDraftPrompt.Input(7, "{}", "hash",
			List.of(new CoverQuestion("지원 동기", 100, null)), EXPERIENCES, REQUIREMENTS, NUMBERS, EXPERIENCE_TEXTS,
			SKILLS);

	static String draft(String paragraphs) {
		return "{\"answers\":[{\"no\":1,\"paragraphs\":[" + paragraphs + "]}]}";
	}

	static String paragraph(String text, String experienceIds, String requirementIds) {
		return "{\"text\":\"" + text + "\",\"experienceIds\":" + experienceIds + ",\"requirementIds\":" + requirementIds
				+ "}";
	}

	static final String GOOD = paragraph("회원 API 를 만들며 서버 개발을 익혔습니다.", "[\"EXP-12\"]", "[\"REQ-5\"]");

	@Test
	void 맞는_초안은_이름을_서버_값으로_채워_통과한다() {
		ValidationResult r = CoverDraftValidator.validate(MAPPER, draft(GOOD), DRAFT);
		assertThat(r.ok()).isTrue();
		assertThat(r.body()).containsEntry("kind", "DRAFT").containsEntry("promptVersion", "cover-draft-v3")
				.containsEntry("requestHash", "hash");
		assertThat(r.body().toString()).contains("name=회원 API 3개월 만들기", "name=Spring Boot", "grounded=true",
				"overBy=0");
		// 문항을 첫머리에 되풀이하면 뗀다
		assertThat(rewrite("지원 동기\n\n저는 서버를 만들었습니다.").body().get("answers").toString()).contains("text=저는 서버를 만들었습니다.");
		assertThat(rewrite("지원 동기는 서버입니다.").body().get("answers").toString()).contains("text=지원 동기는 서버입니다.");
		assertThat(rewrite("지원 동기").error()).isEqualTo("MISSING_ANSWER");
	}

	@Test
	void 입력에_없는_근거_id는_실패() {
		assertThat(CoverDraftValidator.validate(MAPPER, draft(GOOD.replace("EXP-12", "EXP-99")), DRAFT).error())
				.isEqualTo("UNKNOWN_EVIDENCE_ID");
		assertThat(CoverDraftValidator.validate(MAPPER, draft(GOOD.replace("REQ-5", "REQ-99")), DRAFT).error())
				.isEqualTo("UNKNOWN_EVIDENCE_ID");
	}

	@Test
	void 글자_수는_한도의_105퍼센트까지_통과하고_넘으면_실패() {
		String over4 = paragraph("가".repeat(104), "[\"EXP-12\"]", "[]");
		ValidationResult ok = CoverDraftValidator.validate(MAPPER, draft(over4), DRAFT);
		assertThat(ok.ok()).isTrue();
		assertThat(ok.body().toString()).contains("charCount=104", "overBy=4");
		String over6 = paragraph("가".repeat(106), "[\"EXP-12\"]", "[]");
		assertThat(CoverDraftValidator.validate(MAPPER, draft(over6), DRAFT).error()).isEqualTo("LENGTH_EXCEEDED");
		// 문단 글자 수를 합쳐서 센다
		String two = paragraph("가".repeat(60), "[\"EXP-12\"]", "[]") + "," + paragraph("나".repeat(50), "[]", "[]");
		assertThat(CoverDraftValidator.validate(MAPPER, draft(two), DRAFT).error()).isEqualTo("LENGTH_EXCEEDED");
	}

	@Test
	void 지어낸_숫자는_실패하고_근거_id와_날짜의_숫자는_통과시키지_않는다() {
		assertThat(CoverDraftValidator.validate(MAPPER,
				draft(paragraph("20년 동안 개발했습니다.", "[\"EXP-12\"]", "[]")), DRAFT).error())
				.isEqualTo("NUMBER_NOT_IN_INPUT");
		// 입력의 EXP-12 의 12, 날짜 2026 은 사람이 읽는 텍스트가 아니라서 쓸 수 없다
		assertThat(CoverDraftValidator.validate(MAPPER,
				draft(paragraph("12명과 일했습니다.", "[\"EXP-12\"]", "[]")), DRAFT).error())
				.isEqualTo("NUMBER_NOT_IN_INPUT");
		assertThat(CoverDraftValidator.validate(MAPPER,
				draft(paragraph("2026년에 했습니다.", "[\"EXP-12\"]", "[]")), DRAFT).error())
				.isEqualTo("NUMBER_NOT_IN_INPUT");
		// 부분 일치는 안 된다: 입력에 3 이 있어도 30 은 다른 수
		assertThat(CoverDraftValidator.validate(MAPPER,
				draft(paragraph("30개월 했습니다.", "[\"EXP-12\"]", "[]")), DRAFT).error())
				.isEqualTo("NUMBER_NOT_IN_INPUT");
		// 입력에 있는 수(3, 1,000)는 통과한다
		assertThat(CoverDraftValidator.validate(MAPPER,
				draft(paragraph("3개월 동안 1000 건을 다뤘습니다.", "[\"EXP-12\"]", "[]")), DRAFT).error())
				.isEqualTo(null);
	}

	@Test
	void 경험_근거가_없는_문단은_빼지_않고_표시하며_모두_없으면_실패() {
		String ungrounded = paragraph("성장하고 싶습니다.", "[]", "[]");
		ValidationResult r = CoverDraftValidator.validate(MAPPER, draft(GOOD + "," + ungrounded), DRAFT);
		assertThat(r.ok()).isTrue();
		assertThat(r.body().toString()).contains("grounded=true", "grounded=false");
		assertThat(CoverDraftValidator.validate(MAPPER, draft(ungrounded), DRAFT).error())
				.isEqualTo("ANSWER_WITHOUT_EXPERIENCE");
	}

	@Test
	void 인용한_경험에_없는_공고_기술을_쓴_문단은_근거_없음으로_표시하되_실패하지_않는다() {
		String claims = paragraph("회원 API 를 만들며 Spring Boot 로 서버를 개발했습니다.", "[\"EXP-12\"]", "[\"REQ-5\"]");
		ValidationResult r = CoverDraftValidator.validate(MAPPER, draft(claims), DRAFT);
		// 문단이 하나뿐이고 근거 없음으로 표시돼도 "근거 있는 문단이 하나 이상" 규칙(anyGrounded)에는 영향이 없다
		assertThat(r.ok()).isTrue();
		assertThat(r.error()).isNull();
		assertThat(r.body().toString()).contains("grounded=false", "unsupportedSkills=[Spring Boot]");
		assertThat(r.body().toString()).contains("experiences=[{id=12", "requirements=[{id=5");

		// 인용한 경험 글(제목·역량 이름)이나 그 기술 별칭에 있으면 그대로 근거 있음
		Map<String, String> withTech = Map.of("EXP-12", "Spring Boot 회원 API 3개월 만들기");
		CoverDraftPrompt.Input supported = new CoverDraftPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("지원 동기", 100, null)), EXPERIENCES, REQUIREMENTS, NUMBERS, withTech, SKILLS);
		assertThat(CoverDraftValidator.validate(MAPPER, draft(claims), supported).body().toString())
				.contains("grounded=true").doesNotContain("unsupportedSkills");
		Map<String, String> viaAlias = Map.of("EXP-12", "스프링 부트로 회원 API 만들기");
		CoverDraftPrompt.Input aliased = new CoverDraftPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("지원 동기", 100, null)), EXPERIENCES, REQUIREMENTS, NUMBERS, viaAlias, SKILLS);
		assertThat(CoverDraftValidator.validate(MAPPER, draft(claims), aliased).body().toString())
				.contains("grounded=true").doesNotContain("unsupportedSkills");
		// 기술을 안 쓴 문단은 지금 규칙(경험 id 가 있으면 근거 있음) 그대로
		assertThat(CoverDraftValidator.validate(MAPPER, draft(GOOD), DRAFT).body().toString()).contains("grounded=true")
				.doesNotContain("unsupportedSkills");
	}

	@Test
	void 문항마다_답이_하나씩_있어야_한다() {
		CoverDraftPrompt.Input two = new CoverDraftPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("a", 100, null), new CoverQuestion("b", 100, null)), EXPERIENCES, REQUIREMENTS,
				NUMBERS, EXPERIENCE_TEXTS, SKILLS);
		assertThat(CoverDraftValidator.validate(MAPPER, draft(GOOD), two).error()).isEqualTo("MISSING_ANSWER");
		assertThat(CoverDraftValidator.validate(MAPPER, "{\"answers\":[{\"no\":3,\"paragraphs\":[]}]}", two).error())
				.isEqualTo("INVALID_ANSWERS");
		assertThat(CoverDraftValidator.validate(MAPPER, "not json", two).error()).isEqualTo("INVALID_JSON");
	}

	@Test
	void 요구마다_답을_나누면_실패하고_프롬프트는_답_개수를_문항_수로_못박는다() {
		// 12/08 실제 호출: 문항 1개에 요구 9개마다 답을 하나씩(no 1~9) 써서 INVALID_ANSWERS 로 두 번 다 실패했다.
		String perRequirement = "{\"answers\":[{\"no\":1,\"paragraphs\":[" + GOOD + "]},{\"no\":2,\"paragraphs\":[" + GOOD
				+ "]}]}";
		assertThat(CoverDraftValidator.validate(MAPPER, perRequirement, DRAFT).error()).isEqualTo("INVALID_ANSWERS");
		assertThat(DRAFT.userPrompt()).contains("문항은 1개이므로 answers 도 정확히 1개다.")
				.contains("문항 1 은 공백 포함 약 80자(70~90자), 문단 약 1개로 쓴다.");
		assertThat(CoverDraftPrompt.SYSTEM).contains("공고 요구나 경험마다 답을").contains("문항이 1개면 answers 도 1개다");
	}

	// ---- 첨삭 ----

	static final String TEXT = "저는 회원 서비스를 혼자서 만들었습니다.\n  그리고 트래픽을 10배 줄였습니다.";

	static final CoverReviewPrompt.Input REVIEW = new CoverReviewPrompt.Input(7, "{}", "hash",
			List.of(new CoverQuestion("지원 동기", 300, TEXT)), EXPERIENCES, REQUIREMENTS,
			List.of(new CoverReviewPrompt.Missing(5, "Spring Boot", "서버 구현", "REQUIRED", true)),
			CoverChecks.numbersOf(List.of("회원 API 3개월 만들기", "300", TEXT)));

	/** 문항 하나의 구조 진단. 유형의 항목을 모두 GOOD 으로 채운다. */
	static String diagnosis(int no, String type) {
		CoverGuide.QuestionType t = CoverGuide.QuestionType.valueOf(type);
		return "{\"no\":" + no + ",\"questionType\":\"" + type + "\",\"material\":null,\"checks\":{" + t.checks().stream()
				.map(c -> "\"" + c.name() + "\":{\"status\":\"GOOD\",\"quote\":null,\"comment\":\"글에 있습니다.\",\"question\":null}")
				.collect(java.util.stream.Collectors.joining(",")) + "}}";
	}

	static String review(String notes, String claims, String suggestions) {
		return reviewWith(diagnosis(1, "JOB_SKILL"), notes, claims, suggestions);
	}

	static String reviewWith(String diagnosis, String notes, String claims, String suggestions) {
		return "{\"diagnosis\":[" + diagnosis + "],\"missingNotes\":[" + notes + "],\"unsupportedClaims\":[" + claims + "],\"suggestions\":["
				+ suggestions + "]}";
	}

	static final String NOTE = "{\"requirementId\":\"REQ-5\",\"text\":\"회원 API 경험으로 보여 주세요.\"}";
	static final String CLAIM = "{\"no\":1,\"quote\":\"그리고 트래픽을 10배 줄였습니다.\",\"reason\":\"경험 기록에 성과가 없습니다.\",\"experienceIds\":[\"EXP-12\"]}";
	static final String SUGGESTION = "{\"no\":1,\"quote\":\"저는 회원 서비스를 혼자서 만들었습니다.\",\"text\":\"회원 서비스를 설계하고 만들었습니다.\"}";

	@Test
	void 맞는_첨삭은_서버가_정한_빠진_요구에_문장을_붙여_통과한다() {
		ValidationResult r = CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION), REVIEW);
		assertThat(r.ok()).isTrue();
		assertThat(r.body()).containsEntry("kind", "REVIEW").containsEntry("promptVersion", "cover-review-v4");
		assertThat(r.body().toString()).contains("sentence=회원 API 경험으로 보여 주세요.", "name=Spring Boot",
				"name=회원 API 3개월 만들기", "quote=그리고 트래픽을 10배 줄였습니다.");
	}

	@Test
	void 짧은_글도_전체_원문을_인용하면_첨삭을_받는다() {
		CoverReviewPrompt.Input shortInput = new CoverReviewPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("지원 동기", 300, "안녕")), EXPERIENCES, REQUIREMENTS,
				List.of(new CoverReviewPrompt.Missing(5, "Spring Boot", "서버 구현", "REQUIRED", true)), Set.of());
		String suggestion = "{\"no\":1,\"quote\":\"안녕\",\"text\":\"안녕하세요.\"}";
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, "", suggestion), shortInput).body().toString()).contains("suggestions=[안녕하세요.]");
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, "", suggestion.replace("\"quote\":\"안녕\"", "\"quote\":\"안\"")), shortInput).body().toString()).contains("suggestions=[]");
	}

	@Test
	void 원문이_글과_정확히_일치하지_않는_제안은_버린다() {
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM,
				SUGGESTION.replace("혼자서", "함께")), REVIEW).body().toString()).contains("suggestions=[]");
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION), REVIEW).body().toString())
				.contains("suggestionEdits", "quote=저는 회원 서비스를 혼자서 만들었습니다.");
	}

	@Test
	void 인용이_사용자_글에_없는_주장만_버리고_줄바꿈_공백_차이는_허용한다() {
		String invented = CLAIM.replace("트래픽을 10배 줄였습니다", "트래픽을 크게 줄였습니다");
		ValidationResult r = CoverReviewValidator.validate(MAPPER, review(NOTE, invented + "," + CLAIM, SUGGESTION), REVIEW);
		assertThat(r.error()).isNull();
		assertThat(r.body().toString()).contains("quote=그리고 트래픽을 10배 줄였습니다.").doesNotContain("크게 줄였습니다");
		// 비교할 때는 줄바꿈과 앞 공백을 한 칸으로 줄이고, 결과에는 화면이 찾아 칠할 수 있게 글에 있는 그대로 준다
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE,
				CLAIM.replace("그리고 트래픽", "만들었습니다. 그리고 트래픽"), SUGGESTION), REVIEW).body().toString())
				.contains("quote=만들었습니다.\n  그리고 트래픽을 10배 줄였습니다.");
		// 너무 짧은 인용은 인정하지 않는다
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE,
				CLAIM.replace("그리고 트래픽을 10배 줄였습니다.", "저는"), SUGGESTION), REVIEW).body().toString()).contains("claims=[]");
	}

	@Test
	void 서버가_정하지_않은_요구의_문장과_입력에_없는_경험은_버린다() {
		ValidationResult r = CoverReviewValidator.validate(MAPPER, review(NOTE.replace("REQ-5", "REQ-6"), CLAIM, SUGGESTION), REVIEW);
		assertThat(r.error()).isNull();
		assertThat(r.body().get("missing").toString()).contains("name=Spring Boot").doesNotContain("회원 API 경험으로");
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE.replace("REQ-5", "REQ-" + "9".repeat(30)), CLAIM, SUGGESTION), REVIEW).error()).isNull();
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM.replace("EXP-12", "EXP-99"), SUGGESTION), REVIEW).body().get("answers").toString())
				.contains("quote=그리고 트래픽을 10배 줄였습니다.", "experiences=[]");
	}

	@Test
	void 지어낸_숫자가_있는_제안은_버리고_사용자가_쓴_숫자는_다시_말할_수_있다() {
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM, SUGGESTION.replace("회원 서비스를 설계", "99% 회원 서비스를 설계")), REVIEW).body().toString())
				.contains("suggestions=[]").doesNotContain("99%");
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM.replace("경험 기록에 성과가 없습니다.", "10배 성과가 경험 기록에 없습니다."), SUGGESTION), REVIEW).error())
				.isNull();
	}

	@Test
	void 제안이_비어_있거나_조언뿐이면_제안_없이_성공하고_진단이_없으면_실패한다() {
		assertThat(CoverReviewValidator.validate(MAPPER, "{\"missingNotes\":[]}", REVIEW).error())
				.isEqualTo("INVALID_DIAGNOSIS");
		// 12/23 실제 호출: 글에 넣을 문장 대신 조언을 써서, 적용하면 조언이 글에 들어갔다
		String advice = SUGGESTION.replace("회원 서비스를 설계하고 만들었습니다.", "맡은 역할을 구체적으로 설명해 주세요.");
		for (String suggestions : List.of("", advice)) {
			ValidationResult r = CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, suggestions), REVIEW);
			assertThat(r.error()).isNull();
			assertThat(r.body().get("answers").toString()).contains("suggestions=[]", "suggestionEdits=[]");
		}
	}

	@Test
	void 진단은_문항마다_하나씩_있어야_한다() {
		CoverReviewPrompt.Input two = new CoverReviewPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("지원 동기", 300, TEXT), new CoverQuestion("협업 경험", 300, TEXT)), EXPERIENCES,
				REQUIREMENTS, List.of(new CoverReviewPrompt.Missing(5, "Spring Boot", "서버 구현", "REQUIRED", true)),
				CoverChecks.numbersOf(List.of("회원 API 3개월 만들기", "300", TEXT)));
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION), two).error())
				.isEqualTo("INVALID_DIAGNOSIS");
		assertThat(CoverReviewValidator.validate(MAPPER,
				reviewWith(diagnosis(1, "MOTIVATION") + "," + diagnosis(2, "COLLABORATION"), NOTE, CLAIM, SUGGESTION), two).error())
				.isNull();
	}

	@Test
	@SuppressWarnings("unchecked")
	void 문항이_하나면_제안에_순번을_no로_써도_그_문항의_제안으로_두_개까지_받는다() {
		// 12/08 실제 호출: 문항 1개에 제안 3개를 no 1·2·3 으로 써서 실패했다. 문항이 하나면 어느 문항인지 헷갈릴 일이 없다
		String numbered = SUGGESTION + "," + SUGGESTION.replace("\"no\":1", "\"no\":2") + ","
				+ SUGGESTION.replace("\"no\":1", "\"no\":3");
		ValidationResult r = CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, numbered), REVIEW);
		assertThat(r.error()).isNull();
		assertThat((List<Object>) ((List<java.util.Map<String, Object>>) r.body().get("answers")).get(0).get("suggestions")).hasSize(2);
		assertThat(REVIEW.userPrompt()).contains("문항은 1개이므로 diagnosis 도 정확히 1개이고, unsupportedClaims 와 suggestions 의 no 는 1~1 중 하나다");
		assertThat(CoverReviewPrompt.SYSTEM).contains("no 는 제안의 순번이 아니라");
	}

	/** 두 번째 항목(SITUATION)만 바꾼 진단. */
	static String situation(String check) {
		String good = "\"SITUATION\":{\"status\":\"GOOD\",\"quote\":null,\"comment\":\"글에 있습니다.\",\"question\":null}";
		String base = diagnosis(1, "JOB_SKILL");
		assertThat(base).contains(good);
		return base.replace(good, check);
	}

	static String diagnosisError(String diagnosis) {
		return CoverReviewValidator.validate(MAPPER, reviewWith(diagnosis, NOTE, CLAIM, SUGGESTION), REVIEW).error();
	}

	@Test
	@SuppressWarnings("unchecked")
	void 구조_진단은_유형의_항목만_순서대로_주고_글에_없는_인용은_뺀다() {
		String weak = "\"SITUATION\":{\"status\":\"WEAK\",\"quote\":\"그리고 트래픽을 10배 줄였습니다.\",\"comment\":\"맡은 일이 보이지 않습니다.\",\"question\":\"어떤 문제가 있었나요?\"}";
		String extra = weak + ",\"COMPANY\":{\"status\":\"MISSING\",\"comment\":\"x\",\"question\":\"y\"}";
		ValidationResult r = CoverReviewValidator.validate(MAPPER, reviewWith(situation(extra), NOTE, CLAIM, SUGGESTION), REVIEW);
		assertThat(r.error()).isNull();
		var answer = ((List<java.util.Map<String, Object>>) r.body().get("answers")).get(0);
		assertThat(answer).containsEntry("questionType", "JOB_SKILL").containsEntry("questionTypeLabel", "직무 역량")
				.containsEntry("material", null);
		var checks = (List<java.util.Map<String, Object>>) answer.get("checks");
		assertThat(checks).extracting(c -> c.get("key"))
				.containsExactly("ANSWER", "SITUATION", "ACTION", "PROBLEM", "RESULT", "LEARNING");
		assertThat(checks.get(1)).containsEntry("label", "상황과 역할").containsEntry("status", "WEAK")
				.containsEntry("quote", "그리고 트래픽을 10배 줄였습니다.").containsEntry("question", "어떤 문제가 있었나요?");

		ValidationResult invented = CoverReviewValidator.validate(MAPPER,
				reviewWith(situation(weak.replace("그리고 트래픽을 10배 줄였습니다.", "글에 없는 문장입니다.")), NOTE, CLAIM, SUGGESTION), REVIEW);
		assertThat(invented.body().toString()).doesNotContain("글에 없는 문장입니다.");
	}

	@Test
	@SuppressWarnings("unchecked")
	void 되묻는_질문이_없거나_쓸_수_없으면_정해_둔_질문을_주고_빠진_항목은_뺀다() {
		for (String question : List.of("null", "\"77% 줄였나요?\"")) {
			ValidationResult r = CoverReviewValidator.validate(MAPPER, reviewWith(
					situation("\"SITUATION\":{\"status\":\"WEAK\",\"comment\":\"약합니다.\",\"question\":" + question + "}"),
					NOTE, CLAIM, SUGGESTION), REVIEW);
			assertThat(r.error()).isNull();
			var checks = (List<java.util.Map<String, Object>>) ((List<java.util.Map<String, Object>>) r.body().get("answers")).get(0).get("checks");
			assertThat(checks.get(1)).containsEntry("question", CoverGuide.Check.SITUATION.question)
					.containsEntry("hint", CoverGuide.Check.SITUATION.hint);
		}
		// 지원 동기의 항목으로 답하면 직무 역량의 PROBLEM 만 빠진다
		ValidationResult partial = CoverReviewValidator.validate(MAPPER,
				reviewWith(diagnosis(1, "MOTIVATION").replace("MOTIVATION", "JOB_SKILL"), NOTE, CLAIM, SUGGESTION), REVIEW);
		assertThat(partial.error()).isNull();
		assertThat(partial.body().toString()).doesNotContain("key=PROBLEM").contains("key=RESULT");
		// 모르는 유형은 기타로 본다
		assertThat(CoverReviewValidator.validate(MAPPER, reviewWith(diagnosis(1, "JOB_SKILL").replace("JOB_SKILL", "ETC"),
				NOTE, CLAIM, SUGGESTION), REVIEW).body().toString()).contains("questionType=OTHER");
	}

	@Test
	void 진단이_없거나_읽을_수_있는_항목이_거의_없으면_실패() {
		assertThat(diagnosisError("")).isEqualTo("INVALID_DIAGNOSIS");
		assertThat(diagnosisError("{\"no\":1,\"questionType\":\"JOB_SKILL\",\"checks\":{\"ANSWER\":{\"status\":\"GOOD\"},\"RESULT\":{\"status\":\"좋음\"}}}"))
				.isEqualTo("INVALID_DIAGNOSIS");
	}

	@Test
	void 더_맞는_경험은_입력에_있는_것만_이름을_채워_주고_이유가_없으면_버린다() {
		String base = diagnosis(1, "JOB_SKILL");
		String material = "\"material\":{\"experienceId\":\"EXP-12\",\"reason\":\"문제를 푼 과정이 더 잘 보입니다.\"}";
		ValidationResult r = CoverReviewValidator.validate(MAPPER,
				reviewWith(base.replace("\"material\":null", material), NOTE, CLAIM, SUGGESTION), REVIEW);
		assertThat(r.body().toString()).contains("문제를 푼 과정이 더 잘 보입니다.", EXPERIENCES.get("EXP-12"));
		assertThat(CoverReviewValidator.validate(MAPPER, reviewWith(base.replace("\"material\":null", material.replace("EXP-12", "EXP-99")),
				NOTE, CLAIM, SUGGESTION), REVIEW).body().toString()).contains("material=null");
		assertThat(diagnosisError(base.replace("\"material\":null", "\"material\":{\"experienceId\":\"EXP-12\"}"))).isNull();
	}

	static final CoverRewritePrompt.Input REWRITE = new CoverRewritePrompt.Input(7, "{}", "hash",
			List.of(new CoverQuestion("지원 동기", 100, TEXT)), CoverChecks.numbersOf(List.of(TEXT, "응답 시간을 3초에서 1초로 줄였습니다.")),
			List.of(List.of(TEXT, "Redis 로 응답 시간을 3초에서 1초로 줄였습니다.")),
			java.util.Map.of("Redis", List.of("Redis"), "Kafka", List.of("Kafka")));

	static ValidationResult rewrite(String text) {
		return CoverRewriteValidator.validate(MAPPER,
				MAPPER.writeValueAsString(java.util.Map.of("answers", List.of(java.util.Map.of("no", 1, "text", text)))), REWRITE);
	}

	@Test
	void 다시_쓴_글은_답변의_숫자까지_쓸_수_있고_근거_없는_기술은_표시한다() {
		ValidationResult r = rewrite("Redis 로 응답 시간을 3초에서 1초로 줄였습니다.\n\nKafka 도 익혔습니다.");
		assertThat(r.error()).isNull();
		assertThat(r.body()).containsEntry("kind", "REWRITE").containsEntry("promptVersion", "cover-rewrite-v1");
		assertThat(r.body().get("answers").toString()).contains("unsupportedSkills=[Kafka]", "overBy=0");
	}

	@Test
	void 지어낸_숫자가_든_문장만_빼고_문단은_그대로_두며_뺐다고_알린다() {
		ValidationResult r = rewrite("저는 회원 서비스를 만들었습니다. 응답 시간을 90% 줄였습니다.\n\n응답 시간을 3초에서 1초로 줄였습니다.");
		assertThat(r.error()).isNull();
		assertThat(r.body().get("answers").toString())
				.contains("text=저는 회원 서비스를 만들었습니다.\n\n응답 시간을 3초에서 1초로 줄였습니다.", "isTrimmed=true").doesNotContain("90%");
		assertThat(rewrite("응답 시간을 3초에서 1초로 줄였습니다.").body().get("answers").toString()).contains("isTrimmed=false");
		// 남는 글이 반도 안 되면 쓸 수 없는 답이다
		assertThat(rewrite("응답 시간을 90% 줄였습니다.").error()).isEqualTo("NUMBER_NOT_IN_INPUT");
	}

	@Test
	void 한글로_쓴_수는_숫자로_옮겨_써도_된다() {
		assertThat(CoverChecks.countsOf(List.of("두 명씩 의견이 갈렸고 세 번 다시 쟀다"))).contains(new java.math.BigDecimal(2), new java.math.BigDecimal(3));
		assertThat(CoverChecks.hasUnknownNumber("10번 다시 쟀습니다.", CoverChecks.countsOf(List.of("열 번 다시 쟀다")))).isFalse();
		assertThat(CoverChecks.countsOf(List.of("중요한 번호를 모두 명확히 적었다"))).isEmpty();
	}

	@Test
	void 다시_쓴_글이_없거나_그대로거나_너무_길면_실패() {
		assertThat(rewrite(TEXT.replace("\n  ", " ")).error()).isEqualTo("REWRITE_UNCHANGED");
		assertThat(rewrite("가".repeat(120)).body().get("answers").toString()).contains("overBy=20");
		assertThat(rewrite("가".repeat(121)).error()).isEqualTo("LENGTH_EXCEEDED");
		assertThat(CoverRewriteValidator.validate(MAPPER, "{\"answers\":[]}", REWRITE).error()).isEqualTo("MISSING_ANSWER");
		assertThat(CoverRewriteValidator.validate(MAPPER, "글", REWRITE).error()).isEqualTo("INVALID_JSON");
		// 문항이 하나면 번호가 틀려도 그 문항의 글이다
		assertThat(CoverRewriteValidator.validate(MAPPER, "{\"answers\":[{\"no\":2,\"text\":\"서버를 만들었습니다.\"}]}", REWRITE).error()).isNull();
	}

	@Test
	void 글에_이름이_나오는지는_영문은_단어_경계로_한글은_공백을_빼고_본다() {
		assertThat(CoverChecks.mentions("Spring Boot 로 만들었다", "spring boot")).isTrue();
		assertThat(CoverChecks.mentions("Cloud 를 썼다", "C")).isFalse();
		assertThat(CoverChecks.mentions("C 언어를 썼다", "C")).isTrue();
		assertThat(CoverChecks.mentions("서버 구현 경험", "서버구현")).isTrue();
		assertThat(CoverChecks.mentions("아무 말", "Kafka")).isFalse();
	}

}
