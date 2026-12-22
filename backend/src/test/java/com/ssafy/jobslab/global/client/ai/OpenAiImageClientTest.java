package com.ssafy.jobslab.global.client.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.Base64;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import com.ssafy.jobslab.global.client.ai.AiImageClient.AiImage;

/** 이미지 생성 호출의 요청 본문·응답 읽기·오류 메시지. 실제 GMS 는 부르지 않는다. */
class OpenAiImageClientTest {

	static final String BASE = "https://gms.example/v1";
	static final byte[] JPEG = { (byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1, 2, 3 };

	MockRestServiceServer server;
	RestClient restClient;
	OpenAiImageClient client;

	@BeforeEach
	void setUp() {
		RestClient.Builder builder = RestClient.builder().baseUrl(BASE);
		server = MockRestServiceServer.bindTo(builder).build();
		restClient = builder.build();
		client = client("secret-key");
	}

	OpenAiImageClient client(String key) {
		return new OpenAiImageClient(restClient,
				new AiProperties(key, BASE, "gpt-4o-mini", null, null, null, null, null, null, null),
				new AiImageProperties(null, null));
	}

	@Test
	void 가로형_jpeg_한_장을_요청하고_바이트와_토큰을_돌려준다() {
		server.expect(requestTo(BASE + "/images/generations"))
				.andExpect(method(HttpMethod.POST))
				.andExpect(header("Authorization", "Bearer secret-key"))
				.andExpect(jsonPath("$.model").value("gpt-image-2"))
				.andExpect(jsonPath("$.prompt").value("그려 줘"))
				.andExpect(jsonPath("$.n").value(1))
				.andExpect(jsonPath("$.size").value("1536x1024"))
				.andExpect(jsonPath("$.quality").value("low"))
				.andExpect(jsonPath("$.output_format").value("jpeg"))
				.andExpect(jsonPath("$.output_compression").value(85))
				.andRespond(withSuccess("{\"created\":1,\"data\":[{\"b64_json\":\""
						+ Base64.getEncoder().encodeToString(JPEG) + "\"}],\"usage\":{\"total_tokens\":260}}",
						MediaType.APPLICATION_JSON));

		AiImage image = client.generate("그려 줘");

		assertThat(image.bytes()).isEqualTo(JPEG);
		assertThat(image.totalTokens()).isEqualTo(260);
		assertThat(client.model()).isEqualTo("gpt-image-2");
		server.verify();
	}

	@Test
	void GMS_오류는_상태_코드만_담고_키와_프롬프트와_본문을_담지_않는다() {
		server.expect(requestTo(BASE + "/images/generations")).andRespond(withStatus(HttpStatus.UNAUTHORIZED)
				.body("secret-key 비밀 프롬프트").contentType(MediaType.TEXT_PLAIN));

		AiClientException e = catchThrowableOfType(AiClientException.class, () -> client.generate("비밀 프롬프트"));

		assertThat(e.getCode()).isEqualTo("AI_UNAVAILABLE");
		assertThat(e.getMessage()).isEqualTo("AI 호출 실패: HTTP 401");
		server.verify(); // 재시도하지 않는다
	}

	@Test
	void 이미지가_없거나_base64_가_깨진_응답은_AI_UNAVAILABLE_이다() {
		server.expect(requestTo(BASE + "/images/generations"))
				.andRespond(withSuccess("{\"data\":[]}", MediaType.APPLICATION_JSON));
		server.expect(requestTo(BASE + "/images/generations"))
				.andRespond(withSuccess("{\"data\":[{\"b64_json\":\"***\"}]}", MediaType.APPLICATION_JSON));

		assertThat(catchThrowableOfType(AiClientException.class, () -> client.generate("p")).getMessage())
				.isEqualTo("AI 응답에 이미지가 없다");
		AiClientException broken = catchThrowableOfType(AiClientException.class, () -> client.generate("p"));
		assertThat(broken.getCode()).isEqualTo("AI_UNAVAILABLE");
		assertThat(broken.getMessage()).isEqualTo("AI 호출 실패: IllegalArgumentException");
	}

	@Test
	void 키가_없으면_부르지_않고_AI_NOT_CONFIGURED_다() {
		AiClientException e = catchThrowableOfType(AiClientException.class, () -> client(" ").generate("p"));

		assertThat(e.getCode()).isEqualTo("AI_NOT_CONFIGURED");
		server.verify();
	}

}
