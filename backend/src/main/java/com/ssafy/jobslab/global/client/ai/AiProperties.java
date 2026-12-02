package com.ssafy.jobslab.global.client.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 {@code app.ai.*}.
 *
 * @param apiKey GMS 키. 값은 .env 의 AI_API_KEY 에서 온다
 * @param baseUrl OpenAI 호환 주소 (SSAFY GMS)
 * @param model 모델 이름
 * @param dailyLimit 사용자 한 명이 하루(Asia/Seoul)에 만들 수 있는 AI 작업 수. 넘으면 429
 * @param async false 면 AI 작업을 요청 스레드에서 바로 실행한다 (테스트용)
 */
@ConfigurationProperties("app.ai")
public record AiProperties(String apiKey, String baseUrl, String model, Integer dailyLimit, Boolean async) {

	public AiProperties {
		dailyLimit = dailyLimit == null ? 20 : dailyLimit;
		async = async == null ? Boolean.TRUE : async;
	}

	public boolean hasApiKey() {
		return apiKey != null && !apiKey.isBlank();
	}

}
