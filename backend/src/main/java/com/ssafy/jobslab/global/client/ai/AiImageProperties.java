package com.ssafy.jobslab.global.client.ai;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 {@code app.ai.image.*}. 키·주소는 {@link AiProperties} 것을 같이 쓴다.
 *
 * @param model 이미지 모델. 비우면 gpt-image-2 (12/22 확인: SSAFY GMS 에서 이 모델만 된다)
 * @param quality 비우면 low (medium 은 시간 2배 이상·토큰 약 5배, 눈으로 보기에는 low 로 충분했다)
 */
@ConfigurationProperties("app.ai.image")
public record AiImageProperties(String model, String quality) {

	public AiImageProperties {
		model = model == null || model.isBlank() ? "gpt-image-2" : model.strip();
		quality = quality == null || quality.isBlank() ? "low" : quality.strip();
	}

}
