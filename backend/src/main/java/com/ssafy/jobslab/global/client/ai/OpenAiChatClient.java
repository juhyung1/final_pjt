package com.ssafy.jobslab.global.client.ai;

import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * OpenAI 호환 {@code POST /chat/completions} (SSAFY GMS). 응답 형식은 {@code json_object} 로 고정한다.
 * 실패는 {@link AiClientException} 으로 감싸고, 메시지에는 예외 종류만 넣는다.
 */
public class OpenAiChatClient implements AiChatClient {

	private final RestClient restClient;
	private final AiProperties properties;

	public OpenAiChatClient(RestClient restClient, AiProperties properties) {
		this.restClient = restClient;
		this.properties = properties;
	}

	/** 기능별로 정하지 않는 호출의 temperature. */
	static final double DEFAULT_TEMPERATURE = 0.2;

	/** 출력 상한 기본값. 공고 추출(최대 30항목)이 1,200에서 잘려 JSON 이 깨지지 않게 올렸다. 상한일 뿐 쓴 만큼만 과금된다. */
	static final int DEFAULT_MAX_TOKENS = 3000;

	@Override
	public AiCompletion complete(String systemPrompt, String userPrompt) {
		return complete(systemPrompt, userPrompt, DEFAULT_MAX_TOKENS);
	}

	@Override
	public AiCompletion complete(String systemPrompt, String userPrompt, int maxTokens) {
		return post(systemPrompt, userPrompt, maxTokens, properties.model(), DEFAULT_TEMPERATURE);
	}

	@Override
	public AiCompletion complete(String systemPrompt, String userPrompt, String model, double temperature) {
		return post(systemPrompt, userPrompt, DEFAULT_MAX_TOKENS, model, temperature);
	}

	private AiCompletion post(String systemPrompt, String userPrompt, int maxTokens, String model, double temperature) {
		if (!properties.hasApiKey()) {
			throw new AiClientException("AI_NOT_CONFIGURED", "AI_API_KEY 가 비어 있다");
		}
		Map<String, Object> body = Map.of(
				"model", model,
				"temperature", temperature,
				"max_tokens", maxTokens,
				"response_format", Map.of("type", "json_object"),
				"messages", List.of(
						Map.of("role", "system", "content", systemPrompt),
						Map.of("role", "user", "content", userPrompt)));
		ChatResponse response;
		try {
			response = restClient.post()
					.uri("/chat/completions")
					.header("Authorization", "Bearer " + properties.apiKey())
					.contentType(MediaType.APPLICATION_JSON)
					.body(body)
					.retrieve()
					.body(ChatResponse.class);
		} catch (RuntimeException e) {
			throw new AiClientException("AI_UNAVAILABLE", "AI 호출 실패: " + e.getClass().getSimpleName());
		}
		if (response == null || response.choices() == null || response.choices().isEmpty()
				|| response.choices().getFirst().message() == null) {
			throw new AiClientException("AI_UNAVAILABLE", "AI 응답에 choices 가 없다");
		}
		Integer tokens = response.usage() == null ? null : response.usage().totalTokens();
		return new AiCompletion(response.choices().getFirst().message().content(), tokens);
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record ChatResponse(List<Choice> choices, Usage usage) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Choice(Message message) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Message(String content) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Usage(@JsonProperty("total_tokens") Integer totalTokens) {
	}

}
