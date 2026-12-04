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
