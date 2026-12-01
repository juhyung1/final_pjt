package com.ssafy.jobslab.domain.job;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** 직무·역량 API. test 프로필의 H2(MySQL 모드)에 schema.sql 과 역량 사전 v1 시드가 들어 있다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class JobRoleApiTest {

	@Autowired
	MockMvc mockMvc;

	@Test
	void 직무_목록은_로그인_없이_4종과_핵심_역량을_준다() throws Exception {
		mockMvc.perform(get("/api/job-roles"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content", hasSize(4)))
				.andExpect(jsonPath("$.totalElements").value(4))
				.andExpect(jsonPath("$.content[0].name").value("백엔드"))
				.andExpect(jsonPath("$.content[0].baselineType").value("POSTING"))
				.andExpect(jsonPath("$.content[0].coreCompetencies", hasItem("서버 프로그램 구현")))
				.andExpect(jsonPath("$.content[3].baselineType").value("NCS"));
	}

	@Test
	void 직무_목록_검색어는_이름_설명_핵심_역량에서_찾는다() throws Exception {
		mockMvc.perform(get("/api/job-roles").param("keyword", "QA"))
				.andExpect(jsonPath("$.content", hasSize(1)))
				.andExpect(jsonPath("$.content[0].id").value(4));
		mockMvc.perform(get("/api/job-roles").param("keyword", "서버 프로그램"))
				.andExpect(jsonPath("$.content[0].id").value(1));
		mockMvc.perform(get("/api/job-roles").param("keyword", "%"))
				.andExpect(jsonPath("$.content", hasSize(0)));
	}

	@Test
	void 직무_상세는_역량_예시_작업_출처를_준다() throws Exception {
		mockMvc.perform(get("/api/job-roles/4"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.name").value("QA"))
				.andExpect(jsonPath("$.competencies[0].ncsCode").isNotEmpty())
				.andExpect(jsonPath("$.exampleTasks", hasItem("테스트 계획")))
				.andExpect(jsonPath("$.sources[0].baseDate").value("2025-09-14"))
				.andExpect(jsonPath("$.careerNet").doesNotExist());
	}

	@Test
	void 없는_직무는_404_JOB_ROLE_NOT_FOUND() throws Exception {
		mockMvc.perform(get("/api/job-roles/999"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
	}

	@Test
	void 기준선은_로그인_없이_401() throws Exception {
		mockMvc.perform(get("/api/job-roles/1/baseline"))
				.andExpect(status().isUnauthorized());
	}

	@Test
	@WithMockUser
	void 기준선은_항목별로_미확인_상태를_준다() throws Exception {
		mockMvc.perform(get("/api/job-roles/4/baseline"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.baselineType").value("NCS"))
				.andExpect(jsonPath("$.items[0].status").value("UNCONFIRMED"))
				.andExpect(jsonPath("$.items[0].source").isNotEmpty());
	}

	@Test
	@WithMockUser
	void 역량_목록은_직무와_검색어로_거른다() throws Exception {
		mockMvc.perform(get("/api/competencies"))
				.andExpect(jsonPath("$.totalElements").value(25));
		mockMvc.perform(get("/api/competencies").param("jobRoleId", "1").param("keyword", "서버"))
				.andExpect(jsonPath("$.content[0].displayName").value("서버 프로그램 구현"));
	}

	@Test
	void 역량_목록은_로그인_없이_401() throws Exception {
		mockMvc.perform(get("/api/competencies"))
				.andExpect(status().isUnauthorized());
	}

}
