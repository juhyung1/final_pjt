package com.ssafy.jobslab.global.client.careernet;

import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties(CareerNetProperties.class)
public class CareerNetConfig {

	@Bean
	CareerNetClient careerNetClient(CareerNetProperties properties) {
		// 커리어넷이 응답하지 않을 때 서버 시작이 오래 멈추지 않도록 짧게 둔다.
		SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
		requestFactory.setConnectTimeout(Duration.ofSeconds(3));
		requestFactory.setReadTimeout(Duration.ofSeconds(5));
		RestClient restClient = RestClient.builder()
				.baseUrl(properties.baseUrl())
				.requestFactory(requestFactory)
				.build();
		return new CareerNetClient(restClient, properties.apiKey());
	}

}
