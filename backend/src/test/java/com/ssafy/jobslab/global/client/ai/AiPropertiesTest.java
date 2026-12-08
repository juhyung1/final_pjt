package com.ssafy.jobslab.global.client.ai;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.core.io.ClassPathResource;

/** 공고 추출 전용 모델·temperature 기본값 (다른 AI 기능은 model 을 그대로 쓴다). */
class AiPropertiesTest {

	@Test
	void 추출_전용_값을_안_주면_모델은_기본_모델_temperature는_0이다() {
		AiProperties p = new AiProperties("k", "http://x", "gpt-4o-mini", null, null, null, null, null, null);
		assertThat(p.extractModel()).isEqualTo("gpt-4o-mini");
		assertThat(p.extractTemperature()).isZero();
		assertThat(new AiProperties("k", "http://x", "gpt-4o-mini", null, null, null, " ", null, null).extractModel())
				.isEqualTo("gpt-4o-mini");
	}

	@Test
	void 추출_전용_값을_주면_그_값을_쓰고_기본_모델은_바뀌지_않는다() {
		AiProperties p = new AiProperties("k", "http://x", "gpt-4o-mini", null, null, null, "gpt-4o", 0.5, null);
		assertThat(p.extractModel()).isEqualTo("gpt-4o");
		assertThat(p.extractTemperature()).isEqualTo(0.5);
		assertThat(p.model()).isEqualTo("gpt-4o-mini");
	}

	/** 운영 기본값: 12/08 공식 평가(평가용 20건)에서 목표 0.80을 넘은 설정은 gpt-4o 뿐이었다. 되돌리기는 .env 의 AI_EXTRACT_MODEL=gpt-4o-mini. */
	@Test
	void yml_의_추출_모델_기본값은_gpt_4o이고_다른_AI_기능_모델은_gpt_4o_mini다() {
		YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
		yaml.setResources(new ClassPathResource("application.yml"));
		assertThat(yaml.getObject().getProperty("app.ai.extract-model")).isEqualTo("${AI_EXTRACT_MODEL:gpt-4o}");
		assertThat(yaml.getObject().getProperty("app.ai.model")).isEqualTo("${AI_MODEL:gpt-4o-mini}");
	}

}
