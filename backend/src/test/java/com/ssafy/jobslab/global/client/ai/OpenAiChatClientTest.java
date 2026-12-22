package com.ssafy.jobslab.global.client.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** 12/09 키 만료 때 상태 코드가 남지 않아 원인을 가리지 못했다. 실패 메시지에 상태 코드만 남기고 응답 본문·키는 남기지 않는다. */
class OpenAiChatClientTest {

	private static final String BASE = "https://gms.example/v1";

	MockRestServiceServer server;
	OpenAiChatClient client;

	@BeforeEach
	void setUp() {
		RestClient.Builder builder = RestClient.builder().baseUrl(BASE);
		server = MockRestServiceServer.bindTo(builder).build();
		client = new OpenAiChatClient(builder.build(),
				new AiProperties("secret-key", BASE, "gpt-4o-mini", null, null, null, null, null, null, null));
	}

	@Test
	void 응답을_받은_실패는_상태_코드만_메시지에_남긴다() {
		server.expect(requestTo(BASE + "/chat/completions")).andRespond(withStatus(HttpStatus.UNAUTHORIZED)
				.contentType(MediaType.APPLICATION_JSON).body("{\"error\":{\"message\":\"Incorrect API key secret-key\"}}"));

		assertThatThrownBy(() -> client.complete("sys", "user")).isInstanceOfSatisfying(AiClientException.class, e -> {
			assertThat(e.getCode()).isEqualTo("AI_UNAVAILABLE");
			assertThat(e.getMessage()).isEqualTo("AI 호출 실패: HTTP 401").doesNotContain("secret-key");
		});
	}

	@Test
	void 한도와_서버_오류도_코드로_구분된다() {
		server.expect(requestTo(BASE + "/chat/completions")).andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
		assertThatThrownBy(() -> client.complete("sys", "user")).hasMessage("AI 호출 실패: HTTP 429");

		server.reset();
		server.expect(requestTo(BASE + "/chat/completions")).andRespond(withStatus(HttpStatus.BAD_GATEWAY));
		assertThatThrownBy(() -> client.complete("sys", "user")).hasMessage("AI 호출 실패: HTTP 502");
	}

	@Test
	void 성공_응답은_내용과_토큰을_준다() {
		server.expect(requestTo(BASE + "/chat/completions")).andRespond(withSuccess(
				"{\"choices\":[{\"message\":{\"content\":\"{}\"}}],\"usage\":{\"total_tokens\":12}}",
				MediaType.APPLICATION_JSON));

		AiChatClient.AiCompletion completion = client.complete("sys", "user");

		assertThat(completion.content()).isEqualTo("{}");
		assertThat(completion.totalTokens()).isEqualTo(12);
	}

}
