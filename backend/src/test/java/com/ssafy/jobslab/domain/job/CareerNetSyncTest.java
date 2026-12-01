package com.ssafy.jobslab.domain.job;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.ssafy.jobslab.domain.job.service.CareerNetSyncService;
import com.ssafy.jobslab.domain.job.service.CareerNetSyncService.SyncResult;
import com.ssafy.jobslab.global.client.careernet.CareerNetClient;
import com.ssafy.jobslab.global.client.careernet.CareerNetException;
import com.ssafy.jobslab.global.client.careernet.CareerNetJob;

/**
 * 커리어넷 동기화 → job_role_external 저장 → 직무 상세의 careerNet.
 * 외부 호출은 가짜 클라이언트로 바꾸고, 직업 코드는 application.yml 의 기본 매핑(1→834, 2→443, 3→10032, 4→1432)을 쓴다.
 */
@SpringBootTest(properties = "app.careernet.api-key=test-key")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class CareerNetSyncTest {

	@Autowired
	CareerNetSyncService syncService;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	MockMvc mockMvc;

	@MockitoBean
	CareerNetClient client;

	@Test
	void 성공한_직무는_저장하고_실패한_직무는_건너뛴다() throws Exception {
		given(client.fetchJob(834)).willReturn(Optional.of(new CareerNetJob(834, "시스템소프트웨어개발자", "운영체제를 개발합니다.")));
		given(client.fetchJob(443)).willThrow(new CareerNetException("커리어넷 직업 상세 호출 실패: job_cd=443"));
		given(client.fetchJob(10032)).willReturn(Optional.empty());
		given(client.fetchJob(1432)).willReturn(Optional.of(new CareerNetJob(1432, "베타테스터", "결함을 찾습니다.")));

		SyncResult result = syncService.sync();

		assertThat(result.skipped()).isFalse();
		assertThat(result.syncedJobRoleIds()).containsExactly(1L, 4L);
		assertThat(result.failedJobRoleIds()).containsExactly(2L, 3L);
		mockMvc.perform(get("/api/job-roles/4"))
				.andExpect(jsonPath("$.careerNet.jobName").value("베타테스터"))
				.andExpect(jsonPath("$.careerNet.summary").value("결함을 찾습니다."))
				.andExpect(jsonPath("$.careerNet.syncedAt").isNotEmpty());
		mockMvc.perform(get("/api/job-roles/2"))
				.andExpect(jsonPath("$.careerNet").doesNotExist());
	}

	@Test
	void 다시_동기화하면_행을_늘리지_않고_내용을_바꾼다() {
		given(client.fetchJob(1432)).willReturn(Optional.of(new CareerNetJob(1432, "베타테스터", "처음 설명")));
		syncService.sync();
		given(client.fetchJob(1432)).willReturn(Optional.of(new CareerNetJob(1432, "베타테스터", "바뀐 설명")));
		syncService.sync();

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM job_role_external WHERE external_code = '1432'",
				Integer.class)).isEqualTo(1);
		assertThat(jdbc.queryForObject("SELECT summary FROM job_role_external WHERE external_code = '1432'",
				String.class)).isEqualTo("바뀐 설명");
	}

}
