package com.ssafy.jobslab.global.client.google;

import java.net.http.HttpClient;
import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(GoogleOAuthProperties.class)
public class GoogleOAuthConfig {

	@Bean
	GoogleOAuthClient googleOAuthClient(GoogleOAuthProperties properties) {
		// GitHub 연결(GithubOAuthConfig)과 같은 이유: HTTP/1.1 고정, 자동 이동을 따라가지 않아 토큰이 든 머리글이 다른 주소로 가지 않는다.
		HttpClient http = HttpClient.newBuilder()
				.version(HttpClient.Version.HTTP_1_1)
				.followRedirects(HttpClient.Redirect.NEVER)
				.connectTimeout(Duration.ofMillis(properties.connectTimeoutMs()))
				.build();
		return new GoogleOAuthClient(properties, http);
	}

}
