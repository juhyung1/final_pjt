package com.ssafy.jobslab.global.client.work24;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class Work24ClientTest {

	private static final String BASE = "https://www.work24.go.kr/cm/openApi/call/wk/callOpenApiSvcInfo210L01.do";
	private static final String SECRET = "secret-key-123";

	private final RestClient.Builder builder = RestClient.builder();
	private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

	private Work24Client client(String key) {
		return new Work24Client(builder, new Work24Properties(key, BASE, "", null));
	}

	@Test
	void XML_응답을_공고로_바꾼다() {
		server.expect(queryParam("callTp", "L")).andExpect(queryParam("startPage", "1"))
				.andRespond(withSuccess("""
						<?xml version="1.0" encoding="UTF-8"?>
						<wantedRoot><total>2</total><wanted><wantedAuthNo>K1</wantedAuthNo><company>가나</company>
						<title>백엔드 개발자</title><region>서울</region><career>신입</career><regDt>2026-12-01</regDt>
						<closeDt>2026-12-31</closeDt><wantedInfoUrl>https://work24.go.kr/x</wantedInfoUrl></wanted>
						<wanted><wantedAuthNo>K2</wantedAuthNo><title>상시</title><closeDt>채용시까지</closeDt></wanted></wantedRoot>
						""", MediaType.APPLICATION_XML));

		Work24Client.Page page = client(SECRET).fetchPage(1);

		assertThat(page.total()).isEqualTo(2);
		assertThat(page.items()).hasSize(2);
		assertThat(page.items().get(0).expiresAt()).isEqualTo(LocalDate.of(2026, 12, 31));
		assertThat(page.items().get(1).expiresAt()).isNull();
	}

	/** 고용24 채용정보 목록 응답 모양(wantedRoot > total, wanted > wantedAuthNo·company·title·region·career·regDt·closeDt·wantedInfoUrl)의 견본. 한글 제목·태그 안 공백 줄바꿈을 포함한다. */
	@Test
	void 견본_응답에서_직군_제목과_마감일을_읽는다() {
		server.expect(queryParam("callTp", "L")).andRespond(withSuccess("""
				<?xml version="1.0" encoding="UTF-8"?>
				<wantedRoot>
				  <total>3</total><startPage>1</startPage><display>3</display>
				  <wanted>
				    <wantedAuthNo>KJ0001</wantedAuthNo><company>(주)가나다소프트</company>
				    <title>QA 엔지니어 (신입/경력)</title><salTpNm>월급</salTpNm><sal>협의</sal>
				    <region>서울 강남구</region><holidayTpNm>주5일근무</holidayTpNm><minEdubg>대졸</minEdubg>
				    <career>신입/경력</career><regDt>26-12-10</regDt><closeDt>26-12-31</closeDt>
				    <infoSvc>VALIDATION</infoSvc><wantedInfoUrl>https://www.work24.go.kr/wk/a/b/1200/dtlEmpSrchList.do?wantedAuthNo=KJ0001</wantedInfoUrl>
				  </wanted>
				  <wanted>
				    <wantedAuthNo>KJ0002</wantedAuthNo><company>나다라시스템</company>
				    <title>백엔드 개발자(Java)</title><region>경기 성남시</region><career>경력 3년 이상</career>
				    <regDt>2026-12-11</regDt><closeDt>채용시까지</closeDt>
				  </wanted>
				  <wanted><wantedAuthNo>KJ0003</wantedAuthNo><title>프론트엔드(React) 개발자</title><closeDt>20261220</closeDt></wanted>
				</wantedRoot>
				""", MediaType.APPLICATION_XML));

		Work24Client.Page page = client(SECRET).fetchPage(1);

		assertThat(page.total()).isEqualTo(3);
		assertThat(page.items()).extracting(Work24Posting::title)
				.containsExactly("QA 엔지니어 (신입/경력)", "백엔드 개발자(Java)", "프론트엔드(React) 개발자");
		assertThat(page.items().get(0).publishedAt()).isEqualTo(LocalDate.of(2026, 12, 10));
		assertThat(page.items().get(0).expiresAt()).isEqualTo(LocalDate.of(2026, 12, 31));
		assertThat(page.items().get(1).expiresAt()).isNull();
		assertThat(page.items().get(2).expiresAt()).isEqualTo(LocalDate.of(2026, 12, 20));
	}

	@Test
	void 직종코드와_검색어를_요청에_싣는다() {
		server.expect(queryParam("occupation", "133101")).andExpect(queryParam("keyword", "%EB%B0%B1%EC%97%94%EB%93%9C"))
				.andRespond(withSuccess("<wantedRoot><total>0</total></wantedRoot>", MediaType.APPLICATION_XML));
		server.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.queryParam("keyword", "QA"))
				.andRespond(withSuccess("<wantedRoot><total>0</total></wantedRoot>", MediaType.APPLICATION_XML));

		client(SECRET).fetchPage(1, "133101", "백엔드");
		client(SECRET).fetchPage(1, null, "QA");

		server.verify();
	}

	@Test
	void 오류_응답은_예외이고_한_번_다시_시도한다() {
		String err = "<GO24><error>신청하신 OpenApi 서비스가 존재하지 않습니다</error></GO24>";
		server.expect(org.springframework.test.web.client.ExpectedCount.times(2),
				org.springframework.test.web.client.match.MockRestRequestMatchers.anything())
				.andRespond(withSuccess(err, MediaType.APPLICATION_XML));

		assertThatThrownBy(() -> client(SECRET).fetchPage(1)).isInstanceOf(Work24Exception.class);
		server.verify();
	}

	@Test
	void 서버_오류_메시지에_키가_없다() {
		server.expect(org.springframework.test.web.client.ExpectedCount.times(2),
				org.springframework.test.web.client.match.MockRestRequestMatchers.anything())
				.andRespond(withServerError());

		assertThatThrownBy(() -> client(SECRET).fetchPage(1)).isInstanceOf(Work24Exception.class)
				.message().doesNotContain(SECRET);
	}

	@Test
	void 키가_없으면_설정되지_않은_것이다() {
		assertThat(client("").isConfigured()).isFalse();
	}

	@Test
	void 날짜_형식() {
		assertThat(Work24Client.date("20261231")).isEqualTo(LocalDate.of(2026, 12, 31));
		assertThat(Work24Client.date("26-12-31")).isEqualTo(LocalDate.of(2026, 12, 31));
		assertThat(Work24Client.date("채용시까지")).isNull();
	}

}
