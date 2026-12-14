package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.posting.service.Work24PostingImporter;
import com.ssafy.jobslab.global.client.work24.Work24Client;
import com.ssafy.jobslab.global.client.work24.Work24Exception;
import com.ssafy.jobslab.global.client.work24.Work24Posting;
import com.ssafy.jobslab.global.client.work24.Work24Properties;

/** 고용24 가져오기. 외부 호출은 가짜(Work24Client mock)라 실제 API 를 부르지 않는다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class Work24PostingImporterTest {

	@Autowired
	Work24PostingImporter importer;
	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	MockMvc mockMvc;
	@MockitoBean
	Work24Client client;

	private Work24Posting posting(String id, String title, LocalDate end) {
		return new Work24Posting(id, title, "가나다 회사", "서울", "신입", LocalDate.of(2026, 12, 1), end,
				"https://www.work24.go.kr/x/" + id);
	}

	private Work24Properties props(Work24Properties.Role... roles) {
		return new Work24Properties("k", "http://x", "개발", List.of(roles));
	}

	private Long roleOf(String externalId) {
		return jdbc.queryForObject("SELECT job_role_id FROM job_posting WHERE provider='WORK24' AND external_id=?",
				Long.class, externalId);
	}

	@Test
	void 직군마다_조건으로_불러_직군을_저장하고_검색에_직군이_나온다() throws Exception {
		when(client.isConfigured()).thenReturn(true);
		when(client.fetchPage(1, "133101", "백엔드")).thenReturn(new Work24Client.Page(1, List.of(
				posting("W1", "고용24테스트 백엔드 개발자(Java)", LocalDate.now().plusDays(10)))));
		when(client.fetchPage(1, null, "프론트엔드")).thenReturn(new Work24Client.Page(1, List.of(
				posting("W2", "고용24테스트 프론트엔드(React)", LocalDate.now().plusDays(10)))));
		Work24PostingImporter importer = new Work24PostingImporter(client, jdbc, props(
				new Work24Properties.Role(1L, "133101", List.of("백엔드")), new Work24Properties.Role(2L, null, List.of("프론트엔드"))));

		assertThat(importer.importDaily()).isEqualTo(2);
		importer.importDaily();

		assertThat(roleOf("W1")).isEqualTo(1L);
		assertThat(roleOf("W2")).isEqualTo(2L);
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM job_posting WHERE provider='WORK24' AND external_id IN ('W1','W2')", Integer.class))
				.isEqualTo(2);
		mockMvc.perform(get("/api/postings").param("keyword", "고용24테스트").param("jobRoleId", "2"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content.length()").value(1))
				.andExpect(jsonPath("$.content[0].source").value("WORK24"))
				.andExpect(jsonPath("$.content[0].jobRoleId").value(2))
				.andExpect(jsonPath("$.content[0].sourceUrl").value("https://www.work24.go.kr/x/W2"));
	}

	@Test
	void 같은_공고가_두_직군에서_나오면_먼저_처리한_직군을_유지한다() {
		when(client.isConfigured()).thenReturn(true);
		Work24Posting dup = posting("W3", "고용24테스트 백엔드 QA 중복", LocalDate.now().plusDays(10));
		when(client.fetchPage(1, null, "백엔드")).thenReturn(new Work24Client.Page(1, List.of(dup)));
		when(client.fetchPage(1, null, "QA")).thenReturn(new Work24Client.Page(1, List.of(dup)));
		Work24PostingImporter importer = new Work24PostingImporter(client, jdbc, props(
				new Work24Properties.Role(1L, null, List.of("백엔드")), new Work24Properties.Role(4L, null, List.of("QA"))));

		assertThat(importer.importDaily()).isEqualTo(1);
		assertThat(roleOf("W3")).isEqualTo(1L);
	}

	@Test
	void 직군당_쪽수에_상한이_있다() {
		when(client.isConfigured()).thenReturn(true);
		List<Work24Posting> full = java.util.stream.IntStream.range(0, Work24Client.PAGE_SIZE)
				.mapToObj(i -> posting("C" + i, "고용24테스트 백엔드 가득", LocalDate.now().plusDays(10))).toList();
		when(client.fetchPage(anyInt(), any(), any())).thenReturn(new Work24Client.Page(100000, full));
		Work24PostingImporter importer = new Work24PostingImporter(client, jdbc,
				props(new Work24Properties.Role(1L, null, List.of("백엔드"))));

		importer.importDaily();

		verify(client, times(Work24PostingImporter.MAX_PAGES_PER_ROLE)).fetchPage(anyInt(), any(), any());
	}

	@Test
	void 직군의_검색어마다_따로_부르고_걸리지_않은_공고는_가져오지_않는다() {
		when(client.isConfigured()).thenReturn(true);
		when(client.fetchPage(1, null, "QA")).thenReturn(new Work24Client.Page(1, List.of(
				posting("W5", "고용24테스트 QA", LocalDate.now().plusDays(10)))));
		when(client.fetchPage(1, null, "테스트")).thenReturn(new Work24Client.Page(1, List.of(
				posting("W6", "고용24테스트 테스트 엔지니어", LocalDate.now().plusDays(10)))));
		Work24PostingImporter importer = new Work24PostingImporter(client, jdbc,
				props(new Work24Properties.Role(4L, null, List.of("QA", "테스트"))));

		assertThat(importer.importDaily()).isEqualTo(2);
		assertThat(roleOf("W5")).isEqualTo(4L);
		assertThat(roleOf("W6")).isEqualTo(4L);
		verify(client, times(2)).fetchPage(anyInt(), any(), any());
	}

	@Test
	void 직군별_제목_검색어로_나누고_어느_직군도_아닌_공고는_뺀다() {
		when(client.isConfigured()).thenReturn(true);
		LocalDate end = LocalDate.now().plusDays(10);
		when(client.fetchPage(1, null, "QA")).thenReturn(new Work24Client.Page(3, List.of(
				posting("R1", "고용24테스트 QA 엔지니어", end), posting("R5", "고용24테스트 영업 관리 담당", end),
				posting("R6", "고용24테스트 qa 담당 (신입)", end))));
		when(client.fetchPage(1, null, "백엔드")).thenReturn(new Work24Client.Page(1, List.of(
				posting("R2", "고용24테스트 백엔드 개발자(Java)", end))));
		when(client.fetchPage(1, null, "프론트엔드")).thenReturn(new Work24Client.Page(1, List.of(
				posting("R3", "고용24테스트 프론트엔드(React) 개발", end))));
		when(client.fetchPage(1, null, "데이터 엔지니어")).thenReturn(new Work24Client.Page(2, List.of(
				posting("R4", "고용24테스트 데이터엔지니어 모집", end), posting("R7", "고용24테스트 경리 사무원", end))));
		Work24PostingImporter importer = new Work24PostingImporter(client, jdbc, props(
				new Work24Properties.Role(1L, null, List.of("백엔드")), new Work24Properties.Role(2L, null, List.of("프론트엔드")),
				new Work24Properties.Role(3L, null, List.of("데이터 엔지니어")), new Work24Properties.Role(4L, null, List.of("QA"))));

		assertThat(importer.importDaily()).isEqualTo(5);

		assertThat(roleOf("R1")).isEqualTo(4L);
		assertThat(roleOf("R6")).isEqualTo(4L);
		assertThat(roleOf("R2")).isEqualTo(1L);
		assertThat(roleOf("R3")).isEqualTo(2L);
		assertThat(roleOf("R4")).isEqualTo(3L);
		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM job_posting WHERE provider='WORK24' AND external_id IN ('R5','R7')", Integer.class))
				.isZero();
	}

	@Test
	void 고용24_호출이_실패해도_예외를_밖으로_던지지_않는다() {
		when(client.isConfigured()).thenReturn(true);
		when(client.fetchPage(anyInt(), any(), any())).thenThrow(new Work24Exception("고용24 응답 오류: 서비스 없음"));
		Work24PostingImporter importer = new Work24PostingImporter(client, jdbc,
				props(new Work24Properties.Role(1L, null, List.of("백엔드"))));

		assertThat(importer.importDaily()).isZero();
	}

	@Test
	void 직군_설정이_없으면_직군_없이_한_번_읽는다() {
		when(client.isConfigured()).thenReturn(true);
		when(client.fetchPage(1, null, "개발")).thenReturn(new Work24Client.Page(1, List.of(
				posting("W4", "고용24테스트 일반", LocalDate.now().plusDays(10)))));

		assertThat(new Work24PostingImporter(client, jdbc, props()).importDaily()).isEqualTo(1);
		assertThat(roleOf("W4")).isNull();
	}

	@Test
	void 키가_없으면_호출하지_않고_건너뛴다() {
		when(client.isConfigured()).thenReturn(false);

		assertThat(importer.importDaily()).isZero();
		verify(client, never()).fetchPage(anyInt(), any(), any());
	}

}
