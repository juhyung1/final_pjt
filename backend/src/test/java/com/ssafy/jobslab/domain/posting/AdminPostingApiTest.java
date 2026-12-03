package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "admin", roles = "ADMIN")
class AdminPostingApiTest {
	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	long admin;
	@BeforeEach void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES ('admin', 'x', 'admin', 'admin')");
		admin = db.queryForObject("SELECT id FROM users WHERE login_id='admin'", Long.class);
	}
	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token); request.addHeader("X-XSRF-TOKEN", token.getValue()); return request;
		} catch (Exception e) { throw new IllegalStateException(e); }
	}
	long posting() {
		db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,body) VALUES ('MANUAL','제목','회사',1,'ANY','본문')");
		return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}
	@Test void 생성_부분수정_삭제_및_입력검증() throws Exception {
		mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,\"evalSplit\":\"TUNE\",\"body\":\"원문\"}"))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.careerCondition").value("ANY"));
		long id = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"title\":\"새 제목\",\"evalSplit\":null}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.title").value("새 제목"))
				.andExpect(jsonPath("$.body").value("원문")).andExpect(jsonPath("$.evalSplit").value("NONE"));
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"sourceUrl\":\"javascript:alert(1)\"}"))
				.andExpect(status().isBadRequest());
		mvc.perform(delete("/api/admin/postings/{id}", id).with(this::csrf)).andExpect(status().isNoContent());
		mvc.perform(get("/api/admin/postings/{id}", id)).andExpect(status().isNotFound());
	}
	String split(long id) { return db.queryForObject("SELECT eval_split FROM job_posting WHERE id=?", String.class, id); }
	@Test void 공고_구분은_미지정이면_NONE으로_저장한다() throws Exception {
		// 생략·null·빈 문자열(화면 "미지정" 옛 값)은 NONE. eval_split 은 NOT NULL 기본 'NONE' (12/03 W0-08b)
		for (String body : new String[] { "", ",\"evalSplit\":null", ",\"evalSplit\":\"\"", ",\"evalSplit\":\"NONE\"" }) {
			mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
					.content("{\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1" + body + "}"))
					.andExpect(status().isCreated()).andExpect(jsonPath("$.evalSplit").value("NONE"));
			assertThat(split(db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class))).isEqualTo("NONE");
		}
		mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,\"evalSplit\":\"none\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_POSTING"));
		mvc.perform(post("/api/admin/postings").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"title\":\"공고\",\"company\":\"회사\",\"jobRoleId\":1,\"evalSplit\":\"TEST\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_POSTING"));
	}
	@Test void 부분수정에서_공고_구분을_생략하면_그대로_두고_null이면_NONE() throws Exception {
		long id = posting();
		assertThat(split(id)).isEqualTo("NONE"); // 컬럼을 빼고 넣으면 DB 기본값
		db.update("UPDATE job_posting SET eval_split='EVAL' WHERE id=?", id);
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"expiresAt\":\"2026-12-31\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.evalSplit").value("EVAL"));
		assertThat(split(id)).isEqualTo("EVAL");
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"evalSplit\":null}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.evalSplit").value("NONE"));
		assertThat(split(id)).isEqualTo("NONE");
	}
	@Test void 스크랩과_추출근거를_보호한다() throws Exception {
		long id = posting();
		db.update("INSERT INTO scrap (user_id,posting_id,title_snapshot,company_snapshot) VALUES (?,?,'제목','회사')", admin, id);
		mvc.perform(delete("/api/admin/postings/{id}", id).with(this::csrf))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_IN_USE"));
		db.update("INSERT INTO posting_requirement (posting_id,competency_id,requirement_type,quote) VALUES (?,1,'REQUIRED','본문')", id);
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"body\":\"변경\"}"))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_HAS_REQUIREMENTS"));
		assertThat(db.queryForObject("SELECT body FROM job_posting WHERE id=?", String.class, id)).isEqualTo("본문");
	}
	@Test void 진행중_추출과_권한을_검사한다() throws Exception {
		long id = posting();
		db.update("INSERT INTO ai_job (owner_id,posting_id,feature,status,idempotency_key) VALUES (?,?,'EXTRACT','RUNNING','key')", admin, id);
		mvc.perform(get("/api/admin/postings")).andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].extractStatus").value("RUNNING"));
		mvc.perform(patch("/api/admin/postings/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"변경\"}"))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_EXTRACT_RUNNING"));
		mvc.perform(get("/api/admin/postings").with(user("member").roles("USER"))).andExpect(status().isForbidden());
	}
}
