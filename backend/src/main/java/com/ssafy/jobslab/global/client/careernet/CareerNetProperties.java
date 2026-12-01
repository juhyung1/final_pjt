package com.ssafy.jobslab.global.client.careernet;

import java.util.Map;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 {@code app.careernet.*}.
 *
 * @param apiKey 인증키. 값은 .env 의 CAREERNET_API_KEY 에서 온다
 * @param baseUrl 직업백과 오픈API 주소
 * @param syncOnStartup true 면 서버가 뜰 때 한 번 동기화한다
 * @param jobCodes 우리 직무 id → 커리어넷 직업 코드(job_cd)
 */
@ConfigurationProperties("app.careernet")
public record CareerNetProperties(String apiKey, String baseUrl, boolean syncOnStartup, Map<Long, Integer> jobCodes) {

	public CareerNetProperties {
		jobCodes = jobCodes == null ? Map.of() : Map.copyOf(jobCodes);
	}

	public boolean hasApiKey() {
		return apiKey != null && !apiKey.isBlank();
	}

}
