package com.ssafy.jobslab.global.client.ai;

import java.time.Duration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.core.task.TaskExecutor;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.web.client.RestClient;

@Configuration
@EnableConfigurationProperties({ AiProperties.class, AiImageProperties.class })
public class AiConfig {

	@Bean
	AiChatClient aiChatClient(AiProperties properties) {
		// 화면은 최대 60초 기다린다. 한 번 재시도해도 그 안에 끝나도록 읽기 제한을 25초로 둔다.
		SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
		requestFactory.setConnectTimeout(Duration.ofSeconds(5));
		requestFactory.setReadTimeout(Duration.ofSeconds(25));
		RestClient restClient = RestClient.builder()
				.baseUrl(properties.baseUrl())
				.requestFactory(requestFactory)
				.build();
		return new OpenAiChatClient(restClient, properties);
	}

	@Bean
	AiImageClient aiImageClient(AiProperties properties, AiImageProperties image) {
		// 이미지는 10~30초 걸려 글 호출보다 길게 기다린다. 재시도는 하지 않는다.
		SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
		requestFactory.setConnectTimeout(Duration.ofSeconds(5));
		requestFactory.setReadTimeout(Duration.ofSeconds(60));
		RestClient restClient = RestClient.builder()
				.baseUrl(properties.baseUrl())
				.requestFactory(requestFactory)
				.build();
		return new OpenAiImageClient(restClient, properties, image);
	}

	/** AI 작업 전용 스레드. 동시에 4개까지 돌리고 100개까지 줄 세운다. 넘치면 작업을 FAILED(AI_BUSY)로 둔다. */
	@Bean
	TaskExecutor aiJobExecutor(AiProperties properties) {
		if (!properties.async()) {
			return new SyncTaskExecutor();
		}
		ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
		executor.setThreadNamePrefix("ai-job-");
		executor.setCorePoolSize(2);
		executor.setMaxPoolSize(4);
		executor.setQueueCapacity(100);
		executor.initialize();
		return executor;
	}

}
