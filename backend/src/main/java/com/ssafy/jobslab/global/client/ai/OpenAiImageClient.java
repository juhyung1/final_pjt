package com.ssafy.jobslab.global.client.ai;

import java.util.Base64;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

/**
 * OpenAI 호환 {@code POST /images/generations} (SSAFY GMS). 가로형 JPEG 한 장을 받는다.
 * 오류 규칙은 {@link OpenAiChatClient} 와 같다: 메시지에는 HTTP 상태 코드나 예외 종류만 넣고 응답 본문·프롬프트·키는 넣지 않는다.
 */
public class OpenAiImageClient implements AiImageClient {

	private final RestClient restClient;
	private final AiProperties properties;
	private final AiImageProperties image;

	public OpenAiImageClient(RestClient restClient, AiProperties properties, AiImageProperties image) {
		this.restClient = restClient;
		this.properties = properties;
		this.image = image;
	}

	@Override
	public String model() {
		return image.model();
	}

	@Override
	public AiImage generate(String prompt) {
		if (!properties.hasApiKey()) {
			throw new AiClientException("AI_NOT_CONFIGURED", "AI_API_KEY 가 비어 있다");
		}
		Map<String, Object> body = Map.of(
				"model", image.model(),
				"prompt", prompt,
				"n", 1,
				"size", "1536x1024",
				"quality", image.quality(),
				"output_format", "jpeg",
				"output_compression", 85);
		ImageResponse response;
		byte[] bytes;
		try {
			response = restClient.post()
					.uri("/images/generations")
					.header("Authorization", "Bearer " + properties.apiKey())
					.contentType(MediaType.APPLICATION_JSON)
					.body(body)
					.retrieve()
					.body(ImageResponse.class);
			if (response == null || response.data() == null || response.data().isEmpty()
					|| response.data().getFirst() == null || response.data().getFirst().b64Json() == null) {
				throw new AiClientException("AI_UNAVAILABLE", "AI 응답에 이미지가 없다");
			}
			bytes = Base64.getDecoder().decode(response.data().getFirst().b64Json());
		} catch (AiClientException e) {
			throw e;
		} catch (RestClientResponseException e) {
			throw new AiClientException("AI_UNAVAILABLE", "AI 호출 실패: HTTP " + e.getStatusCode().value());
		} catch (RuntimeException e) {
			throw new AiClientException("AI_UNAVAILABLE", "AI 호출 실패: " + e.getClass().getSimpleName());
		}
		Integer tokens = response.usage() == null ? null : response.usage().totalTokens();
		return new AiImage(bytes, tokens);
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record ImageResponse(List<Data> data, Usage usage) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Data(@JsonProperty("b64_json") String b64Json) {
	}

	@JsonIgnoreProperties(ignoreUnknown = true)
	record Usage(@JsonProperty("total_tokens") Integer totalTokens) {
	}

}
