package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.never;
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
import com.ssafy.jobslab.global.client.work24.Work24Posting;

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

	@Test
	void 두_번_돌려도_공고가_늘지_않고_검색에_출처가_나온다() throws Exception {
		when(client.isConfigured()).thenReturn(true);
		when(client.fetchPage(anyInt())).thenReturn(new Work24Client.Page(2, List.of(
				posting("W1", "고용24테스트 백엔드", LocalDate.now().plusDays(10)),
				posting("W2", "고용24테스트 지난공고", LocalDate.now().minusDays(3)))));

		importer.importDaily();
		importer.importDaily();

		assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM job_posting WHERE provider='WORK24' AND external_id IN ('W1','W2')", Integer.class))
				.isEqualTo(2);
		assertThat(jdbc.queryForObject("SELECT career_condition FROM job_posting WHERE external_id='W1'", String.class))
				.isEqualTo("NEWCOMER");
		mockMvc.perform(get("/api/postings").param("keyword", "고용24테스트"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content.length()").value(1))
				.andExpect(jsonPath("$.content[0].source").value("WORK24"))
				.andExpect(jsonPath("$.content[0].jobRoleId").doesNotExist())
				.andExpect(jsonPath("$.content[0].sourceUrl").value("https://www.work24.go.kr/x/W1"));
	}

	@Test
	void 키가_없으면_호출하지_않고_건너뛴다() {
		when(client.isConfigured()).thenReturn(false);

		assertThat(importer.importDaily()).isZero();
		verify(client, never()).fetchPage(anyInt());
	}

}
