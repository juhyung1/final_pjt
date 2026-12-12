package com.ssafy.jobslab.global.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

	@Bean
	public OpenAPI openApi() {
		return new OpenAPI().info(new Info()
				.title("Fitroute API")
				.version("v1.3")
				.description("직무를 직접 체험해 보고 기록하는 서비스의 백엔드 API"));
	}

}
