package com.ssafy.jobslab.global.client.publicdata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class PublicRecruitmentClientTest {

	private static final String BASE = "https://apis.data.go.kr/1051000/recruitment";
	private static final String QUERY = "&resultType=json&pageNo=1&numOfRows=1000&ncsCdLst=R600020&ongoingYn=Y";

	private final RestClient.Builder builder = RestClient.builder();
	private final MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();

	private PublicRecruitmentClient client(String key) {
		return new PublicRecruitmentClient(builder, new PublicDataProperties(key, BASE));
	}

	@Test
	void Encoding_키는_다시_인코딩하지_않고_응답을_바꾼다() {
		server.expect(requestTo(BASE + "/list?serviceKey=ab%2Bc%3D%3D" + QUERY))
				.andRespond(withSuccess("""
						{"resultCode":200,"resultMsg":"성공했습니다.","totalCount":1,"result":[{
						 "recrutPblntSn":307684,"recrutPbancTtl":"전산직 채용","instNm":"한국기관",
						 "hireTypeNmLst":"정규직","recrutSeNm":"신입","workRgnNmLst":"서울",
						 "pbancBgngYmd":"20261201","pbancEndYmd":"20261215","srcUrl":"https://example.com",
						 "ncsCdLst":"R600020"}]}
						""", MediaType.APPLICATION_JSON));

		List<PublicRecruitment> result = client("ab%2Bc%3D%3D").fetchOngoing();

		assertThat(result).containsExactly(new PublicRecruitment(307684, "전산직 채용", "한국기관", "정규직", "신입", "서울",
				LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 15), "https://example.com"));
		server.verify();
	}

	@Test
	void Decoding_키는_인코딩해서_보낸다() {
		server.expect(requestTo(BASE + "/list?serviceKey=ab%2Bc%3D%3D" + QUERY))
				.andRespond(withSuccess("{\"resultCode\":200,\"result\":[]}", MediaType.APPLICATION_JSON));

		assertThat(client("ab+c==").fetchOngoing()).isEmpty();
		server.verify();
	}

	@Test
	void 호출_실패는_키_없는_예외로_바꾼다() {
		server.expect(requestTo(BASE + "/list?serviceKey=secret-key" + QUERY)).andRespond(withServerError());

		assertThatThrownBy(() -> client("secret-key").fetchOngoing())
				.isInstanceOf(PublicDataException.class)
				.hasNoCause()
				.message().doesNotContain("secret-key");
	}

	@Test
	void 키가_없으면_부르지_않고_예외() {
		assertThat(client(" ").isConfigured()).isFalse();
		assertThatThrownBy(() -> client(null).fetchOngoing()).isInstanceOf(PublicDataException.class);
		server.verify();
	}

}
