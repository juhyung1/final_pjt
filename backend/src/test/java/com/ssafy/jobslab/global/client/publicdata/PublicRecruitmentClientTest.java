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
	void 상세에_쓰는_칸은_줄바꿈을_맞추고_긴_글은_자른다() {
		String longText = "가".repeat(PublicRecruitmentClient.MAX_TEXT + 500);
		server.expect(requestTo(BASE + "/list?serviceKey=k" + QUERY))
				.andRespond(withSuccess("{\"resultCode\":200,\"result\":[{\"recrutPblntSn\":1,\"recrutPbancTtl\":\"t\","
						+ "\"aplyQlfcCn\":\"□ 첫 줄\\r\\n□ 둘째 줄\",\"prefCn\":\"" + longText + "\",\"prefCondCn\":\"  \","
						+ "\"scrnprcdrMthdExpln\":\"절차\",\"disqlfcRsn\":\"결격\",\"acbgCondNmLst\":\"학력무관,석사\","
						+ "\"recrutNope\":9,\"ncsCdNmLst\":\"정보통신\",\"replmprYn\":\"Y\"},"
						+ "{\"recrutPblntSn\":2,\"recrutNope\":\"약간명\",\"replmprYn\":\"N\"}]}", MediaType.APPLICATION_JSON));

		List<PublicRecruitment> result = client("k").fetchOngoing();

		PublicRecruitment.Detail detail = result.get(0).detail();
		assertThat(detail.qualification()).isEqualTo("□ 첫 줄\n□ 둘째 줄");
		assertThat(detail.preference()).startsWith("가".repeat(PublicRecruitmentClient.MAX_TEXT) + "\n…").contains("원문에서 확인");
		assertThat(detail.preferenceCondition()).isNull();
		assertThat(detail.process()).isEqualTo("절차");
		assertThat(detail.disqualification()).isEqualTo("결격");
		assertThat(detail.education()).isEqualTo("학력무관,석사");
		assertThat(detail.headcount()).isEqualTo(9);
		assertThat(detail.ncsNames()).isEqualTo("정보통신");
		assertThat(detail.substitute()).isTrue();
		// 인원 칸의 모양이 달라도 목록 전체가 실패하지 않는다
		assertThat(result.get(1).detail().headcount()).isNull();
		assertThat(result.get(1).detail().substitute()).isFalse();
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
