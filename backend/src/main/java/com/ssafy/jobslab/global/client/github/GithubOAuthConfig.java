package com.ssafy.jobslab.global.client.github;

import java.net.http.HttpClient;
import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(GithubOAuthProperties.class)
public class GithubOAuthConfig {

	@Bean
	GithubOAuthClient githubOAuthClient(GithubOAuthProperties properties) {
		// GitHub 가 느려도 승인 뒤 화면이 오래 멈추지 않게 제한 시간을 짧게 둔다(설계 3.4: 3초).
		// HTTP/1.1 고정, 자동 이동(리다이렉트) 따라가지 않음: 토큰이 든 머리글이 다른 주소로 가지 않게 한다.
		HttpClient http = HttpClient.newBuilder()
				.version(HttpClient.Version.HTTP_1_1)
				.followRedirects(HttpClient.Redirect.NEVER)
				.connectTimeout(Duration.ofMillis(properties.connectTimeoutMs()))
				.build();
		return new GithubOAuthClient(properties, http);
	}

}
