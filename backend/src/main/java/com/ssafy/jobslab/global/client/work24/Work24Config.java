package com.ssafy.jobslab.global.client.work24;

import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/** 고용24 클라이언트 설정. 연결 5초, 읽기 15초. */
@Configuration
@EnableConfigurationProperties(Work24Properties.class)
public class Work24Config {

	@Bean
	Work24Client work24Client(Work24Properties properties) {
		SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
		factory.setConnectTimeout(Duration.ofSeconds(5));
		factory.setReadTimeout(Duration.ofSeconds(15));
		return new Work24Client(RestClient.builder().requestFactory(factory), properties);
	}

}
