package com.ssafy.jobslab.global.client.work24;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 고용24(work24.go.kr) 채용정보 Open API 설정. 키는 .env 의 API_24_KEY 에서 읽는다(없으면 가져오기를 건너뛴다).
 *
 * @param key 인증키(authKey). 로그·오류 메시지에 절대 넣지 않는다.
 * @param baseUrl 채용정보 목록 End Point
 * @param keyword 제목 검색어. 비우면 전체. 확인 필요: 실제 검색 동작
 */
@ConfigurationProperties("app.work24")
public record Work24Properties(String key, String baseUrl, String keyword) {

	public boolean hasKey() {
		return key != null && !key.isBlank();
	}

}
