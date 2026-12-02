package com.ssafy.jobslab.global;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthFlowTest {
	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate jdbc;

	@Test
	void registration_login_session_and_logout() throws Exception {
		Cookie csrf = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		String registration = """
				{"loginId":"auth-flow","password":"password123","name":"홍길동","nickname":"길동"}
				""";
		mvc.perform(post("/api/users").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content(registration))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("USER"));
		String hash = jdbc.queryForObject("SELECT password_hash FROM users WHERE login_id = ?", String.class, "auth-flow");
		assertNotEquals("password123", hash);
		mvc.perform(post("/api/users").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content(registration)).andExpect(status().isConflict());
		mvc.perform(post("/api/auth/login").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"loginId\":\"auth-flow\",\"password\":\"wrong\"}"))
				.andExpect(status().isUnauthorized());
		MockHttpSession before = new MockHttpSession();
		before.setNew(false);
		String oldId = before.getId();
		var result = mvc.perform(post("/api/auth/login").session(before).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.with(request -> { request.setRequestedSessionId(oldId); request.setRequestedSessionIdValid(true); return request; })
				.contentType(MediaType.APPLICATION_JSON).content("{\"loginId\":\"auth-flow\",\"password\":\"password123\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.loginId").value("auth-flow")).andReturn();
		MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
		assertNotEquals(oldId, session.getId());
		mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("길동"));
		mvc.perform(get("/api/analyses/latest").session(session)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
		Cookie fresh = mvc.perform(get("/api/auth/csrf").session(session)).andReturn().getResponse().getCookie("XSRF-TOKEN");
		mvc.perform(post("/api/auth/logout").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue()))
				.andExpect(status().isNoContent());
		assertTrue(session.isInvalid());
		mvc.perform(get("/api/auth/me")).andExpect(status().isUnauthorized());
	}
}
