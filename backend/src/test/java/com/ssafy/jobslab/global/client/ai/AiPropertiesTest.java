package com.ssafy.jobslab.global.client.ai;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** 공고 추출 전용 모델·temperature 기본값 (다른 AI 기능은 model 을 그대로 쓴다). */
class AiPropertiesTest {

	@Test
	void 추출_전용_값을_안_주면_모델은_기본_모델_temperature는_0이다() {
		AiProperties p = new AiProperties("k", "http://x", "gpt-4o-mini", null, null, null, null, null);
		assertThat(p.extractModel()).isEqualTo("gpt-4o-mini");
		assertThat(p.extractTemperature()).isZero();
		assertThat(new AiProperties("k", "http://x", "gpt-4o-mini", null, null, null, " ", null).extractModel())
				.isEqualTo("gpt-4o-mini");
	}

	@Test
	void 추출_전용_값을_주면_그_값을_쓰고_기본_모델은_바뀌지_않는다() {
		AiProperties p = new AiProperties("k", "http://x", "gpt-4o-mini", null, null, null, "gpt-4o", 0.5);
		assertThat(p.extractModel()).isEqualTo("gpt-4o");
		assertThat(p.extractTemperature()).isEqualTo(0.5);
		assertThat(p.model()).isEqualTo("gpt-4o-mini");
	}

}
