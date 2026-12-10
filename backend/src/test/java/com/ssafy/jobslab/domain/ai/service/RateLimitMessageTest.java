package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;

/** 하루 한도 초과(429) 안내 문구. 첫 문장은 모두 같고 둘째 문장만 기능마다 다르다. DB 없이 돈다. */
class RateLimitMessageTest {

	static final String FIRST = "오늘 AI 요청 한도(20회)를 다 썼어요. ";
	static final String COMMON = "내일 다시 요청할 수 있어요.";

	@Test
	void 기능마다_둘째_문장이_다르다() {
		Map<String, String> expected = Map.of(
				"BRIEFING", "점수와 근거는 계속 볼 수 있어요.",
				"EXPERIMENT", "실험은 직접 작성해서 만들 수 있어요.",
				"RETRO", "회고는 이미 저장돼 있어요.",
				"POSTING_HELPER", "공고 본문과 요구 역량은 계속 볼 수 있어요.",
				"SKILL_TAG", "역량은 직접 골라 추가할 수 있어요.",
				"COVER_DRAFT", "공고와 내 경험 기록은 계속 볼 수 있어요.",
				"JOB_COMPARE", "직무 목록과 직무 상세는 계속 볼 수 있어요.");
		expected.forEach((feature, hint) ->
				assertThat(AiJobService.rateLimitMessage(20, feature)).as(feature).isEqualTo(FIRST + hint));
	}

	@Test
	void 확인하지_못한_기능과_모르는_기능은_공통_문장() {
		assertThat(AiJobService.rateLimitMessage(20, "COVER_REVIEW")).isEqualTo(FIRST + COMMON);
		assertThat(AiJobService.rateLimitMessage(20, "UNKNOWN")).isEqualTo(FIRST + COMMON);
		assertThat(AiJobService.rateLimitMessage(20, null)).isEqualTo(FIRST + COMMON);
	}

	@Test
	void 한도_숫자를_문구에_넣는다() {
		assertThat(AiJobService.rateLimitMessage(5, "JOB_COMPARE")).startsWith("오늘 AI 요청 한도(5회)를");
	}
}
