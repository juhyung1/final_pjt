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

	static String review(String notes, String claims, String suggestions) {
		return "{\"missingNotes\":[" + notes + "],\"unsupportedClaims\":[" + claims + "],\"suggestions\":["
				+ suggestions + "]}";
	}

	static final String NOTE = "{\"requirementId\":\"REQ-5\",\"text\":\"회원 API 경험으로 보여 주세요.\"}";
	static final String CLAIM = "{\"no\":1,\"quote\":\"그리고 트래픽을 10배 줄였습니다.\",\"reason\":\"경험 기록에 성과가 없습니다.\",\"experienceIds\":[\"EXP-12\"]}";
	static final String SUGGESTION = "{\"no\":1,\"quote\":\"저는 회원 서비스를 혼자서 만들었습니다.\",\"text\":\"성과를 경험 기록과 맞춰 주세요.\"}";

	@Test
	void 맞는_첨삭은_서버가_정한_빠진_요구에_문장을_붙여_통과한다() {
		ValidationResult r = CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION), REVIEW);
		assertThat(r.ok()).isTrue();
		assertThat(r.body()).containsEntry("kind", "REVIEW").containsEntry("promptVersion", "cover-review-v3");
		assertThat(r.body().toString()).contains("sentence=회원 API 경험으로 보여 주세요.", "name=Spring Boot",
				"name=회원 API 3개월 만들기", "quote=그리고 트래픽을 10배 줄였습니다.");
	}

	@Test
	void 짧은_글도_전체_원문을_인용하면_첨삭을_받는다() {
		CoverReviewPrompt.Input shortInput = new CoverReviewPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("지원 동기", 300, "안녕")), EXPERIENCES, REQUIREMENTS,
				List.of(new CoverReviewPrompt.Missing(5, "Spring Boot", "서버 구현", "REQUIRED", true)), Set.of());
		String suggestion = "{\"no\":1,\"quote\":\"안녕\",\"text\":\"안녕하세요.\"}";
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, "", suggestion), shortInput).ok()).isTrue();
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, "", suggestion.replace("\"quote\":\"안녕\"", "\"quote\":\"안\"")), shortInput).error())
				.isEqualTo("QUOTE_NOT_IN_TEXT");
	}

	@Test
	void 제안의_원문은_실제_글과_정확히_일치해야_한다() {
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM,
				SUGGESTION.replace("혼자서", "함께")), REVIEW).error()).isEqualTo("QUOTE_NOT_IN_TEXT");
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION), REVIEW).body().toString())
				.contains("suggestionEdits", "quote=저는 회원 서비스를 혼자서 만들었습니다.");
	}

	@Test
	void 인용이_사용자_글에_없으면_실패하고_줄바꿈_공백_차이는_허용한다() {
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM.replace("트래픽을 10배 줄였습니다", "트래픽을 크게 줄였습니다"), SUGGESTION), REVIEW).error())
				.isEqualTo("QUOTE_NOT_IN_TEXT");
		// 글의 줄바꿈과 앞 공백이 있어도 한 칸으로 줄여서 비교한다
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE,
				CLAIM.replace("그리고 트래픽", "만들었습니다. 그리고 트래픽"), SUGGESTION), REVIEW).error()).isNull();
		// 너무 짧은 인용은 인정하지 않는다
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE,
				CLAIM.replace("그리고 트래픽을 10배 줄였습니다.", "저는"), SUGGESTION), REVIEW).error())
				.isEqualTo("QUOTE_NOT_IN_TEXT");
	}

	@Test
	void 서버가_정하지_않은_요구_id와_입력에_없는_경험_id는_실패() {
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE.replace("REQ-5", "REQ-6"), CLAIM, SUGGESTION), REVIEW).error())
				.isEqualTo("UNKNOWN_MISSING_REQUIREMENT");
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM.replace("EXP-12", "EXP-99"), SUGGESTION), REVIEW).error())
				.isEqualTo("UNKNOWN_EVIDENCE_ID");
	}

	@Test
	void 설명과_제안의_지어낸_숫자는_실패하지만_사용자가_쓴_숫자는_다시_말할_수_있다() {
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM, SUGGESTION.replace("성과를", "99% 성과를")), REVIEW).error())
				.isEqualTo("NUMBER_NOT_IN_INPUT");
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM.replace("경험 기록에 성과가 없습니다.", "10배 성과가 경험 기록에 없습니다."), SUGGESTION), REVIEW).error())
				.isNull();
	}

	@Test
	void 제안이_하나도_없으면_실패() {
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, ""), REVIEW).error())
				.isEqualTo("INVALID_SUGGESTIONS");
		assertThat(CoverReviewValidator.validate(MAPPER, "{\"suggestions\":[]}", REVIEW).error())
				.isEqualTo("INVALID_SUGGESTIONS");
	}

	@Test
	void 문항마다_제안이_하나_이상_없으면_실패() {
		CoverReviewPrompt.Input two = new CoverReviewPrompt.Input(7, "{}", "hash",
				List.of(new CoverQuestion("지원 동기", 300, TEXT), new CoverQuestion("협업 경험", 300, TEXT)), EXPERIENCES,
				REQUIREMENTS, List.of(new CoverReviewPrompt.Missing(5, "Spring Boot", "서버 구현", "REQUIRED", true)),
				CoverChecks.numbersOf(List.of("회원 API 3개월 만들기", "300", TEXT)));
		// 1번에만 제안이 있으면 2번의 "고칠 제안"이 비므로 받지 않는다
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION), two).error())
				.isEqualTo("INVALID_SUGGESTIONS");
		assertThat(CoverReviewValidator.validate(MAPPER,
				review(NOTE, CLAIM, SUGGESTION + "," + SUGGESTION.replace("\"no\":1", "\"no\":2")), two).error()).isNull();
	}

	@Test
	void 제안에_순번을_no로_쓰면_실패하고_프롬프트는_no가_문항_번호라고_못박는다() {
		// 12/08 실제 호출: 문항 1개에 제안 3개를 no 1·2·3 으로 써서 INVALID_SUGGESTIONS 로 실패했다(글이 길어 제안이 여러 개일 때)
		String numbered = SUGGESTION + "," + SUGGESTION.replace("\"no\":1", "\"no\":2") + ","
				+ SUGGESTION.replace("\"no\":1", "\"no\":3");
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, numbered), REVIEW).error())
				.isEqualTo("INVALID_SUGGESTIONS");
		assertThat(CoverReviewValidator.validate(MAPPER, review(NOTE, CLAIM, SUGGESTION + "," + SUGGESTION), REVIEW).ok())
				.isTrue();
		assertThat(REVIEW.userPrompt()).contains("문항은 1개이므로 unsupportedClaims 와 suggestions 의 no 는 1~1 중 하나다");
		assertThat(CoverReviewPrompt.SYSTEM).contains("no 는 제안의 순번이 아니라");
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
