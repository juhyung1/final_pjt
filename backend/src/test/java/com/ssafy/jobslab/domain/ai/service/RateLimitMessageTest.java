package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** 하루 한도 초과(429) 안내 문구. 모든 기능이 같은 문장이고 한도 숫자만 들어간다. DB 없이 돈다. */
class RateLimitMessageTest {

	@Test
	void 모든_기능이_같은_문장이다() {
		assertThat(AiJobService.rateLimitMessage(20))
				.isEqualTo("오늘 AI 요청 한도(20회)를 다 썼어요. 내일 다시 요청할 수 있어요.");
	}

	@Test
	void 한도_숫자를_문구에_넣는다() {
		assertThat(AiJobService.rateLimitMessage(5)).startsWith("오늘 AI 요청 한도(5회)를");
	}
}
