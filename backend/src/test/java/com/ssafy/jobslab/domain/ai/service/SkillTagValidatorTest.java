package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import tools.jackson.databind.json.JsonMapper;

/** 역량 추천(SKILL_TAG) 응답 검사 (DB 없이). 정수가 아닌 숫자는 버린다. */
class SkillTagValidatorTest {

	static final JsonMapper MAPPER = JsonMapper.builder().build();

	static final SkillTagPrompt.Input INPUT = new SkillTagPrompt.Input(5, 1, "{}", Map.of(1L, "백엔드", 2L, "협업"));

	static String answer(String items) {
		return "{\"suggestions\":[" + items + "]}";
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> suggestions(ValidationResult r) {
		return (List<Map<String, Object>>) r.body().get("suggestions");
	}

	@Test
	void 맞는_응답은_이름을_서버_값으로_채워_통과한다() {
		ValidationResult r = SkillTagValidator.validate(MAPPER,
				answer("{\"competencyId\":1,\"level\":2,\"reason\":\"API 를 만들었어요\"}"), INPUT);
		assertThat(r.ok()).isTrue();
		assertThat(suggestions(r)).hasSize(1);
		assertThat(suggestions(r).get(0)).containsEntry("competencyId", 1L).containsEntry("competencyName", "백엔드")
				.containsEntry("level", 2);
	}

	@Test
	void competencyId가_소수면_그_항목을_버린다() {
		// 1.9 를 asLong() 하면 1 이 되어 다른 역량으로 저장되던 문제
		ValidationResult r = SkillTagValidator.validate(MAPPER,
				answer("{\"competencyId\":1.9,\"level\":1},{\"competencyId\":2,\"level\":1}"), INPUT);
		assertThat(r.ok()).isTrue();
		assertThat(suggestions(r)).extracting(s -> s.get("competencyId")).containsExactly(2L);
	}

	@Test
	void level이_소수면_그_항목을_버린다() {
		// 2.7 을 asInt() 하면 2 가 되어 다른 level 로 저장되던 문제
		ValidationResult r = SkillTagValidator.validate(MAPPER,
				answer("{\"competencyId\":1,\"level\":2.7},{\"competencyId\":2,\"level\":1}"), INPUT);
		assertThat(r.ok()).isTrue();
		assertThat(suggestions(r)).extracting(s -> s.get("competencyId")).containsExactly(2L);
	}

	@Test
	void 실수로_쓴_1점0과_문자열_숫자도_버리고_모두_빠지면_실패() {
		// 단순함을 위해 정수 노드가 아니면 값이 같아도(1.0) 받지 않는다
		assertThat(SkillTagValidator.validate(MAPPER, answer("{\"competencyId\":1.0,\"level\":1}"), INPUT).error())
				.isEqualTo("NO_VALID_SUGGESTION");
		assertThat(SkillTagValidator.validate(MAPPER, answer("{\"competencyId\":1,\"level\":2.0}"), INPUT).error())
				.isEqualTo("NO_VALID_SUGGESTION");
		assertThat(SkillTagValidator.validate(MAPPER, answer("{\"competencyId\":\"1\",\"level\":\"1\"}"), INPUT).error())
				.isEqualTo("NO_VALID_SUGGESTION");
	}
}
