package com.ssafy.jobslab.global.client.publicdata;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 공공데이터포털 설정. 키는 .env 의 PUBLIC_DATA_SERVICE_KEY 에서 읽는다.
 *
 * @param serviceKey 일반 인증키. Encoding 키(%가 들어 있음)와 Decoding 키 둘 다 받는다.
 * @param recruitmentBaseUrl 재정경제부 공공기관 채용정보 조회서비스 End Point
 */
@ConfigurationProperties("app.public-data")
public record PublicDataProperties(String serviceKey, String recruitmentBaseUrl) {

	public boolean hasServiceKey() {
		return serviceKey != null && !serviceKey.isBlank();
	}

}
