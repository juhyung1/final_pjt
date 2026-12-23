package com.ssafy.jobslab.domain.posting;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * 경험 공백 분석 API (JL06). H2 에 역량 사전 v1 시드가 있고, 공고·요구 역량·경험은 테스트마다 넣고 되돌린다.
 * 백엔드(직무 1) 공고와 기대값:
 * <ul>
 * <li>p1(마감): 역량1 필수 승인 + 기술(역량1) 필수 승인(같은 공고라 1건) + 역량3 우대 수정 + 역량5 검수 전(제외)</li>
 * <li>p2: 역량1 우대 사람 입력 + 역량3 필수 승인</li>
 * <li>p3: 역량4 EXCLUDED 뿐 → 기준 공고 아님</li>
 * <li>p4: 역량1 우대 승인</li>
 * </ul>
 * 기준 공고 3건. 역량1 3건 100.0% 필수 1건 (내 기록 2건) / 역량3 2건 66.7% 필수 1건 (기록 없음).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class PostingGapApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	long older;
	long newer;

	@BeforeEach
	void setUp() {
		long tester = insertUser("tester");
		long other = insertUser("other");
		insertUser("newbie");

		long p1 = insertPosting(1, "2026-01-01");
		long skill = insertSkill("Spring Boot", 1);
		requirement(p1, 1L, null, "REQUIRED", "AI", "APPROVED");
		requirement(p1, null, skill, "REQUIRED", "AI", "APPROVED");
		requirement(p1, 3L, null, "PREFERRED", "AI", "EDITED");
		requirement(p1, 5L, null, "REQUIRED", "AI", "PENDING");
		long p2 = insertPosting(1, null);
		requirement(p2, 1L, null, "PREFERRED", "HUMAN", null);
		requirement(p2, 3L, null, "REQUIRED", "AI", "APPROVED");
		long p3 = insertPosting(1, null);
		requirement(p3, 4L, null, "REQUIRED", "AI", "EXCLUDED");
		long p4 = insertPosting(1, null);
		requirement(p4, 1L, null, "PREFERRED", "AI", "APPROVED");
		long frontend = insertPosting(2, null);
		requirement(frontend, 2L, null, "REQUIRED", "AI", "APPROVED");

		older = insertExperience(tester, "2026-11-02");
		newer = insertExperience(tester, "2026-11-10");
		tag(older, 1, 1);
		tag(newer, 1, 2);
		tag(insertExperience(other, "2026-11-03"), 3, 2); // 남의 기록은 내 근거가 아니다
	}

	@Test
	void 직무별_요구_역량_비율은_비회원도_본다() throws Exception {
		mockMvc.perform(get("/api/postings/requirement-stats").param("jobRoleId", "1").with(anonymous()))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.postingCount").value(3))
				.andExpect(jsonPath("$.items", hasSize(2)))
				.andExpect(jsonPath("$.items[0].competencyId").value(1))
				.andExpect(jsonPath("$.items[0].ratio").value(100.0))
				.andExpect(jsonPath("$.items[1].ratio").value(66.7))
				.andExpect(jsonPath("$.items[0].experienceIds").doesNotExist());
		mockMvc.perform(get("/api/postings/requirement-stats").param("jobRoleId", "999").with(anonymous()))
				.andExpect(status().isNotFound());
	}

	@Test
	void 요구_역량을_근거_있음과_기록_없음으로_나눈다() throws Exception {
		mockMvc.perform(get("/api/postings/gap").param("jobRoleId", "1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.jobRoleName").value("백엔드"))
				.andExpect(jsonPath("$.postingCount").value(3))
				.andExpect(jsonPath("$.hasExperience").value(true))
				.andExpect(jsonPath("$.evidenced", hasSize(1)))
				.andExpect(jsonPath("$.evidenced[0].competencyId").value(1))
				.andExpect(jsonPath("$.evidenced[0].postingCount").value(3))
				.andExpect(jsonPath("$.evidenced[0].requiredPostingCount").value(1))
				.andExpect(jsonPath("$.evidenced[0].ratio").value(100.0))
				.andExpect(jsonPath("$.evidenced[0].experienceIds", contains((int) newer, (int) older)))
				.andExpect(jsonPath("$.gaps", hasSize(1)))
				.andExpect(jsonPath("$.gaps[0].competencyId").value(3))
				.andExpect(jsonPath("$.gaps[0].competencyName").value("데이터 입출력 구현"))
				.andExpect(jsonPath("$.gaps[0].postingCount").value(2))
				.andExpect(jsonPath("$.gaps[0].requiredPostingCount").value(1))
				.andExpect(jsonPath("$.gaps[0].ratio").value(66.7))
				.andExpect(jsonPath("$.gaps[0].experienceIds", hasSize(0)));
	}

	@Test
	@WithMockUser(username = "newbie")
	void 기록이_없으면_모두_공백이다() throws Exception {
		mockMvc.perform(get("/api/postings/gap").param("jobRoleId", "1"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.hasExperience").value(false))
				.andExpect(jsonPath("$.evidenced", hasSize(0)))
				.andExpect(jsonPath("$.gaps", hasSize(2)))
				.andExpect(jsonPath("$.gaps[0].competencyId").value(1));
	}

	@Test
	void 확정된_요구_역량이_없는_직무는_빈_결과다() throws Exception {
		mockMvc.perform(get("/api/postings/gap").param("jobRoleId", "3"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.postingCount").value(0))
				.andExpect(jsonPath("$.gaps", hasSize(0)))
				.andExpect(jsonPath("$.evidenced", hasSize(0)));
	}

	@Test
	void 없는_직무는_404() throws Exception {
		mockMvc.perform(get("/api/postings/gap").param("jobRoleId", "999"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
	}

	@Test
	void 직무_id_가_없으면_400() throws Exception {
		mockMvc.perform(get("/api/postings/gap")).andExpect(status().isBadRequest());
	}

	@Test
	void 비회원은_401() throws Exception {
		mockMvc.perform(get("/api/postings/gap").param("jobRoleId", "1").with(anonymous()))
				.andExpect(status().isUnauthorized());
	}

	long insertUser(String loginId) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId,
				loginId, loginId);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertPosting(long jobRoleId, String expiresAt) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, expires_at)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', ?, 'ANY', ?)", jobRoleId,
				expiresAt == null ? null : java.sql.Date.valueOf(expiresAt));
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long insertSkill(String name, long competencyId) {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (?, ?)", competencyId, name);
		return jdbc.queryForObject("SELECT id FROM skill WHERE name = ?", Long.class, name);
	}

	void requirement(long postingId, Long competencyId, Long skillId, String type, String extractedBy,
			String reviewStatus) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type,"
				+ " extracted_by, review_status) VALUES (?, ?, ?, ?, ?, ?)", postingId, competencyId, skillId, type,
				extractedBy, reviewStatus);
	}

	long insertExperience(long userId, String doneDate) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, ?, 'PROJECT', '테스트 경험')",
				userId, java.sql.Date.valueOf(doneDate));
		return jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
	}

	void tag(long experienceId, long competencyId, int level) {
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, ?, ?)",
				experienceId, competencyId, level);
	}

}
