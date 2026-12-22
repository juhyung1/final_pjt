package com.ssafy.jobslab.domain.schedule.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** 마감 일정 제목 규칙. 같은 표를 mock 테스트(frontend/tests/scrap-deadline-title.test.mjs)도 쓴다. */
class ScrapDeadlineTitleTest {

	@ParameterizedTest(name = "{0} / {1}")
	@CsvSource(delimiter = '|', textBlock = """
			회사 | 백엔드 공고 | 회사 백엔드 공고 마감
			한국저작권보호원 | 한국저작권보호원 2027년 기간제 채용 공고 | 한국저작권보호원 2027년 기간제 채용 공고 마감
			한국조폐공사 | 2027년도 제1차 한국조폐공사 화폐본부 채용공고 | 2027년도 제1차 한국조폐공사 화폐본부 채용공고 마감
			한국수자원공사 | [한국수자원공사] 경남서부권지사 채용 공고 | [한국수자원공사] 경남서부권지사 채용 공고 마감
			한전KDN | 한전KDN(주) 제천지사 모집공고 | 한전KDN(주) 제천지사 모집공고 마감
			(재)우체국금융개발원 | 우체국금융개발원 2027년 1차 공개채용 | 우체국금융개발원 2027년 1차 공개채용 마감
			재단법인 한국장기조직기증원 | (재)한국장기조직기증원 제5차 공개채용 | (재)한국장기조직기증원 제5차 공개채용 마감
			㈜파인워크 | 파인워크 백엔드 인턴 | 파인워크 백엔드 인턴 마감
			Fitroute | FITROUTE 프론트엔드 | FITROUTE 프론트엔드 마감
			토스 | 토스뱅크 제휴 서버 개발자 | 토스 토스뱅크 제휴 서버 개발자 마감
			KT | KTX 정비 시스템 운영 | KT KTX 정비 시스템 운영 마감
			(주) | 신입 공채 | (주) 신입 공채 마감
			A+B(테스트) | A+B(테스트) 채용 | A+B(테스트) 채용 마감
			""")
	void 공고명에_회사가_있으면_다시_붙이지_않는다(String company, String postingTitle, String expected) {
		assertThat(ScrapDeadlineTitle.of(company, postingTitle)).isEqualTo(expected);
	}

	@Test
	void 회사를_붙이든_안_붙이든_100자_안으로_자른다() {
		assertThat(ScrapDeadlineTitle.of("회사", "가".repeat(200))).hasSize(98).startsWith("회사 가").endsWith("가 마감");
		assertThat(ScrapDeadlineTitle.of("회사", "회사 " + "가".repeat(200))).hasSize(98).startsWith("회사 가").endsWith("가 마감");
	}

}
