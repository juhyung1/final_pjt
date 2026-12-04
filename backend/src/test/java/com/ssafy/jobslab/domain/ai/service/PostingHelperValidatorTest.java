package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.ssafy.jobslab.domain.ai.service.PostingHelperPrompt.Gap;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.RequirementRow;

import tools.jackson.databind.json.JsonMapper;

/** 공고 도우미 응답 검사와 공백 역량 계산 (DB 없이). */
class PostingHelperValidatorTest {

	static final JsonMapper MAPPER = JsonMapper.builder().build();

	static final PostingHelperPrompt.Input INPUT = new PostingHelperPrompt.Input(7,
			"{\"requirements\":[{\"id\":\"REQ-5\"}],\"experiences\":[{\"id\":\"EXP-12\"}],\"gaps\":[{\"competencyId\":3}]}",
			Map.of("EXP-12", "회원 API 만들기"), Map.of("REQ-5", "Spring Boot"),
			List.of(new Gap(3, "메시지 처리", "REQUIRED")), true);

	static String answer(String summary, String questionBlock, String notes) {
		return "{\"summary\":\"" + summary + "\",\"questions\":[" + questionBlock + "],\"gapNotes\":[" + notes + "]}";
	}

	static final String Q = "{\"question\":\"질문\",\"requirementIds\":[\"REQ-5\"],\"experienceIds\":[\"EXP-12\"],\"answerHint\":\"힌트\"}";

	@Test
	void 맞는_응답은_이름을_서버_값으로_채워_통과한다() {
		ValidationResult r = PostingHelperValidator.validate(MAPPER, answer("요약", Q,
				"{\"competencyId\":3,\"text\":\"문장\"}"), INPUT);
		assertThat(r.ok()).isTrue();
		assertThat(r.body()).containsEntry("promptVersion", "posting-helper-v1").containsEntry("postingId", 7L);
		assertThat(r.body().toString()).contains("name=Spring Boot", "name=회원 API 만들기", "sentence=문장",
				"competencyName=메시지 처리");
	}

	@Test
	void 입력에_없는_요구_경험_id는_실패() {
		assertThat(PostingHelperValidator.validate(MAPPER, answer("요약",
				Q.replace("REQ-5", "REQ-99"), ""), INPUT).error()).isEqualTo("UNKNOWN_EVIDENCE_ID");
		assertThat(PostingHelperValidator.validate(MAPPER, answer("요약",
				Q.replace("EXP-12", "EXP-99"), ""), INPUT).error()).isEqualTo("UNKNOWN_EVIDENCE_ID");
	}

	@Test
	void 요구_근거가_없는_질문은_빼고_모두_빠지면_실패() {
		String noReq = "{\"question\":\"질문\",\"requirementIds\":[],\"experienceIds\":[]}";
		assertThat(PostingHelperValidator.validate(MAPPER, answer("요약", noReq + "," + Q, ""), INPUT).ok()).isTrue();
		assertThat(PostingHelperValidator.validate(MAPPER, answer("요약", noReq, ""), INPUT).error())
				.isEqualTo("QUESTION_WITHOUT_EVIDENCE");
	}

	@Test
	void 서버가_정하지_않은_공백_역량_id는_실패() {
		assertThat(PostingHelperValidator.validate(MAPPER, answer("요약", Q,
				"{\"competencyId\":4,\"text\":\"문장\"}"), INPUT).error()).isEqualTo("UNKNOWN_GAP_COMPETENCY");
	}

	static final PostingHelperPrompt.Input RICH = new PostingHelperPrompt.Input(7,
			"{\"posting\":{\"title\":\"백엔드 신입 채용\"},\"requirements\":[{\"id\":\"REQ-5\",\"name\":\"Spring Boot\","
					+ "\"quote\":\"Spring Boot 3년 이상, 처리량 3.5배, 월 1,000건\"}],"
					+ "\"experiences\":[{\"id\":\"EXP-20\",\"date\":\"2026-11-02\",\"title\":\"회원 API 만들기\"}],"
					+ "\"gaps\":[{\"competencyId\":3,\"name\":\"메시지 처리\"}]}",
			Map.of("EXP-20", "회원 API 만들기"), Map.of("REQ-5", "Spring Boot"),
			List.of(new Gap(3, "메시지 처리", "REQUIRED")), true);

	static boolean numberFails(String summary) {
		return "NUMBER_NOT_IN_INPUT".equals(PostingHelperValidator.validate(MAPPER, answer(summary,
				Q.replace("EXP-12", "EXP-20"), ""), RICH).error());
	}

	@Test
	void 날짜_안_숫자로_지어낸_수는_실패() {
		assertThat(numberFails("20년 경력자를 찾습니다")).isTrue();
		assertThat(numberFails("2026년 경력")).isTrue();
		assertThat(numberFails("11개월")).isTrue();
		assertThat(numberFails("2명")).isTrue();
	}

	@Test
	void 근거_id_안_숫자는_출력에서도_입력에서도_무시() {
		assertThat(numberFails("EXP-20 경험을 살린다")).isFalse();
		assertThat(numberFails("REQ-99 를 본다")).isFalse();
		assertThat(numberFails("20개를 만들었다")).isTrue(); // id EXP-20 의 20 은 근거가 아니다
		assertThat(numberFails("5개 요구")).isTrue(); // REQ-5 의 5 도 근거가 아니다
	}

	@Test
	void 입력_텍스트에_있는_수는_통과() {
		assertThat(numberFails("Spring Boot 3년 이상을 요구합니다")).isFalse();
		assertThat(numberFails("처리량 3.5배")).isFalse();
		assertThat(numberFails("월 1,000건")).isFalse();
		assertThat(numberFails("월 1000건")).isFalse();
	}

	@Test
	void 부분_일치는_거부() {
		assertThat(numberFails("30년")).isTrue(); // 3 은 있지만 30 은 없다
		assertThat(numberFails("35배")).isTrue();
		assertThat(numberFails("3.50배")).isFalse(); // 같은 값
		assertThat(numberFails("3.6배")).isTrue();
		assertThat(numberFails("1,00건")).isTrue();
		assertThat(numberFails("100건")).isTrue();
	}

	@Test
	void 수_추출은_소수_쉼표_id_날짜를_구분한다() {
		assertThat(NumericClaims.numbersIn("3, 3.5, 1,000 그리고 2026-11-02 EXP-20 CHK-7"))
				.containsExactlyInAnyOrder(new java.math.BigDecimal("3"), new java.math.BigDecimal("3.5"),
						new java.math.BigDecimal("1E+3"));
		assertThat(NumericClaims.numbersIn("20년")).doesNotContain(new java.math.BigDecimal("2026"));
	}

	@Test
	void 입력_집합은_id_date_competencyId_필드를_뺀다() {
		assertThat(NumericClaims.numbersInJson(MAPPER, RICH.inputJson()))
				.containsExactlyInAnyOrder(new java.math.BigDecimal("3"), new java.math.BigDecimal("3.5"),
						new java.math.BigDecimal("1E+3"));
	}

	@Test
	void 입력에_없는_숫자는_실패() {
		assertThat(PostingHelperValidator.validate(MAPPER, answer("지원자의 87%가 합격", Q, ""), INPUT).error())
				.isEqualTo("NUMBER_NOT_IN_INPUT");
		assertThat(PostingHelperValidator.validate(MAPPER, answer("요약", Q,
				"{\"competencyId\":3,\"text\":\"공고 4300개\"}"), INPUT).error()).isEqualTo("NUMBER_NOT_IN_INPUT");
	}

	@Test
	void 깨진_응답은_코드로_실패() {
		assertThat(PostingHelperValidator.validate(MAPPER, "not json", INPUT).error()).isEqualTo("INVALID_JSON");
		assertThat(PostingHelperValidator.validate(MAPPER, "{\"questions\":[]}", INPUT).error())
				.isEqualTo("MISSING_SUMMARY");
		assertThat(PostingHelperValidator.validate(MAPPER, "{\"summary\":\"x\"}", INPUT).error())
				.isEqualTo("INVALID_QUESTIONS");
	}

	@Test
	void 공백_역량은_내_경험에_없는_것만_필수_우대_순으로_최대_3개() {
		List<RequirementRow> reqs = List.of(
				new RequirementRow(1, 1, 10L, "Spring", 10, "서버 구현", "PREFERRED", null),
				new RequirementRow(2, 1, null, null, 11, "배포", "REQUIRED", null),
				new RequirementRow(3, 1, null, null, 12, "테스트", "UNSPECIFIED", null),
				new RequirementRow(4, 1, null, null, 13, "DB", "PREFERRED", null),
				new RequirementRow(5, 1, null, null, 14, "UI", "REQUIRED", null),
				new RequirementRow(6, 1, null, null, 11, "배포", "PREFERRED", null));
		List<Gap> gaps = PostingHelperPrompt.computeGaps(reqs, Set.of(14L));
		assertThat(gaps).extracting(Gap::competencyId).containsExactly(11L, 10L, 13L);
		assertThat(gaps.get(0).requirementType()).isEqualTo("REQUIRED");
	}

}
