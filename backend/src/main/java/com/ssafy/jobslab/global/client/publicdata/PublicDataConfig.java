package com.ssafy.jobslab.global.client.publicdata;

import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * 공공데이터포털 클라이언트 설정. RestClient 를 빈으로 따로 두지 않아서 다른 외부 API 클라이언트와 주입이 섞이지 않는다.
 */
@Configuration
@EnableConfigurationProperties(PublicDataProperties.class)
public class PublicDataConfig {

	@Bean
	PublicRecruitmentClient publicRecruitmentClient(PublicDataProperties properties) {
		SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
		factory.setConnectTimeout(Duration.ofSeconds(3));
		factory.setReadTimeout(Duration.ofSeconds(5));
		return new PublicRecruitmentClient(RestClient.builder().requestFactory(factory), properties);
	}

}
