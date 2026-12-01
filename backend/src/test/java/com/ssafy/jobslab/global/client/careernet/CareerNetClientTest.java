package com.ssafy.jobslab.global.client.careernet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** 응답 모양은 2026-12-01 실제 호출(job_cd=834) 결과를 줄여서 썼다. */
class CareerNetClientTest {

	private static final String BASE = "https://career.example/openapi";

	MockRestServiceServer server;
	CareerNetClient client;

	@BeforeEach
	void setUp() {
		RestClient.Builder builder = RestClient.builder().baseUrl(BASE);
		server = MockRestServiceServer.bindTo(builder).build();
		client = new CareerNetClient(builder.build(), "secret-key");
	}

	@Test
	void 상세의_하는_일을_줄바꿈으로_이어_설명으로_쓴다() {
		server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE + "/job.json")))
				.andExpect(method(HttpMethod.GET))
				.andExpect(queryParam("seq", "834"))
				.andExpect(queryParam("apiKey", "secret-key"))
				.andRespond(withSuccess("""
						{"workList":[{"work":"운영체제를 개발합니다. "},{"work":"성능을 평가합니다."},{"work":""}],
						 "baseInfo":{"job_nm":"시스템소프트웨어개발자","job_cd":834,"wlb":"보통이상"},
						 "tagList":["수리·논리력"]}
						""", MediaType.APPLICATION_JSON));

		CareerNetJob job = client.fetchJob(834).orElseThrow();

		assertThat(job.jobCode()).isEqualTo(834);
		assertThat(job.jobName()).isEqualTo("시스템소프트웨어개발자");
		assertThat(job.summary()).isEqualTo("운영체제를 개발합니다.\n성능을 평가합니다.");
		server.verify();
	}

	@Test
	void 없는_코드는_빈_상세가_와서_빈_값을_준다() {
		server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE + "/job.json")))
				.andRespond(withSuccess("""
						{"workList":[],"baseInfo":null,"tagList":[""]}
						""", MediaType.APPLICATION_JSON));

		assertThat(client.fetchJob(962)).isEmpty();
	}

	@Test
	void 호출_실패는_키가_없는_메시지로_감싼다() {
		server.expect(requestTo(org.hamcrest.Matchers.startsWith(BASE + "/job.json")))
				.andRespond(withServerError());

		assertThatThrownBy(() -> client.fetchJob(834))
				.isInstanceOf(CareerNetException.class)
				.hasMessageContaining("job_cd=834")
				.hasMessageNotContaining("secret-key")
				.hasNoCause();
	}

}
