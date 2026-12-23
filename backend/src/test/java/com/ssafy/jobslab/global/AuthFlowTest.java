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

import com.ssafy.jobslab.domain.auth.email.VerifiedSignup;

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
				{"loginId":"auth-flow@example.com","password":"Password123!","name":"홍길동","nickname":"길동","agreeTerms":true,"agreePrivacy":true}
				""";
		mvc.perform(post("/api/users").session(VerifiedSignup.session("auth-flow@example.com")).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content(registration))
				.andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("USER"));
		String hash = jdbc.queryForObject("SELECT password_hash FROM users WHERE login_id = ?", String.class, "auth-flow@example.com");
		assertNotEquals("Password123!", hash);
		mvc.perform(post("/api/users").session(VerifiedSignup.session("auth-flow@example.com")).cookie(csrf)
				.header("X-XSRF-TOKEN", csrf.getValue()).contentType(MediaType.APPLICATION_JSON).content(registration))
				.andExpect(status().isConflict());
		mvc.perform(post("/api/auth/login").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"loginId\":\"auth-flow@example.com\",\"password\":\"wrong\"}"))
				.andExpect(status().isUnauthorized());
		MockHttpSession before = new MockHttpSession();
		before.setNew(false);
		String oldId = before.getId();
		var result = mvc.perform(post("/api/auth/login").session(before).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.with(request -> { request.setRequestedSessionId(oldId); request.setRequestedSessionIdValid(true); return request; })
				.contentType(MediaType.APPLICATION_JSON).content("{\"loginId\":\"auth-flow@example.com\",\"password\":\"Password123!\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.loginId").value("auth-flow@example.com")).andReturn();
		MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
		assertNotEquals(oldId, session.getId());
		mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("길동"));
		mvc.perform(get("/api/analyses/latest").session(session)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
		Cookie fresh = mvc.perform(get("/api/auth/csrf").session(session)).andReturn().getResponse().getCookie("XSRF-TOKEN");
		mvc.perform(put("/api/users/me/profile").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"weeklyMinutes\":120,\"exploreGoal\":\"COMPARE\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.weeklyMinutes").value(120));
		mvc.perform(get("/api/users/me/profile").session(session)).andExpect(status().isOk())
				.andExpect(jsonPath("$.exploreGoal").value("COMPARE"));
		// 학습 단계는 없앴다(12/23). 배포 전에 열어 둔 화면이 아직 보내도 무시하고 닉네임만 저장한다.
		mvc.perform(patch("/api/users/me").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"nickname\":\"새별명\",\"learningStage\":\"BEGINNER\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("새별명"))
				.andExpect(jsonPath("$.learningStage").doesNotExist());
		mvc.perform(get("/api/auth/me").session(session)).andExpect(jsonPath("$.nickname").value("새별명"));
		Long id = jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, "auth-flow@example.com");
		mvc.perform(put("/api/users/me/interest-roles").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"jobRoleIds\":[1,2]}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.jobRoleIds.length()").value(2));
		mvc.perform(put("/api/users/me/interest-roles").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"jobRoleIds\":[999999]}"))
				.andExpect(status().isBadRequest());
		mvc.perform(get("/api/users/me").session(session)).andExpect(jsonPath("$.jobRoleIds.length()").value(2))
				.andExpect(jsonPath("$.email").value("auth-flow@example.com"));
		jdbc.update("INSERT INTO post(author_id,board_type,title,body,visibility,anonymous) VALUES (?,'FREE','공개','body','PUBLIC',FALSE)", id);
		jdbc.update("INSERT INTO post(author_id,board_type,title,body,visibility,anonymous) VALUES (?,'FREE','익명','body','PUBLIC',TRUE)", id);
		jdbc.update("INSERT INTO post(author_id,board_type,title,body,visibility,anonymous) VALUES (?,'FREE','비공개','body','PRIVATE',FALSE)", id);
		mvc.perform(get("/api/users/" + id).session(session)).andExpect(status().isOk())
				.andExpect(jsonPath("$.nickname").value("새별명")).andExpect(jsonPath("$.name").doesNotExist()).andExpect(jsonPath("$.email").doesNotExist())
				.andExpect(jsonPath("$.activities.length()").value(1)).andExpect(jsonPath("$.activities[0].title").value("공개"));
		mvc.perform(post("/api/auth/logout").session(session).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue()))
				.andExpect(status().isNoContent());
		assertTrue(session.isInvalid());
		mvc.perform(get("/api/auth/me")).andExpect(status().isOk()).andExpect(content().string(""));
		mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized());
	}

	@Test
	void withdrawal_removes_private_data_preserves_posts_and_revokes_other_sessions() throws Exception {
		Cookie token = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		mvc.perform(post("/api/users").session(VerifiedSignup.session("withdraw-test@example.com")).cookie(token)
				.header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"loginId\":\"withdraw-test@example.com\",\"password\":\"Password123!\",\"name\":\"이름\",\"nickname\":\"별명\",\"agreeTerms\":true,\"agreePrivacy\":true}"))
				.andExpect(status().isCreated());
		String credentials = "{\"loginId\":\"withdraw-test@example.com\",\"password\":\"Password123!\"}";
		var login1 = mvc.perform(post("/api/auth/login").cookie(token).header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON).content(credentials)).andReturn();
		MockHttpSession first = (MockHttpSession) login1.getRequest().getSession(false);
		Cookie token2 = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		var login2 = mvc.perform(post("/api/auth/login").cookie(token2).header("X-XSRF-TOKEN", token2.getValue()).contentType(MediaType.APPLICATION_JSON).content(credentials)).andReturn();
		MockHttpSession second = (MockHttpSession) login2.getRequest().getSession(false);
		long id = jdbc.queryForObject("SELECT id FROM users WHERE login_id='withdraw-test@example.com'", Long.class);
		jdbc.update("INSERT INTO user_profile(user_id,weekly_minutes) VALUES (?,120)", id);
		jdbc.update("INSERT INTO user_interest_role(user_id,job_role_id) VALUES (?,1)", id);
		jdbc.update("INSERT INTO experience(user_id,done_date,type,task) VALUES (?,CURRENT_DATE,'PROJECT','private')", id);
		long experience = jdbc.queryForObject("SELECT id FROM experience WHERE user_id=?", Long.class, id);
		jdbc.update("INSERT INTO checkin(user_id,experience_id,reason,done_date) VALUES (?,?,'INTEREST',CURRENT_DATE)", id, experience);
		jdbc.update("INSERT INTO analysis_snapshot(user_id,period_start,period_end,input_revision,formula_version,dictionary_version,status) VALUES (?,CURRENT_DATE,CURRENT_DATE,1,'v1','v1','CURRENT')", id);
		long snapshot = jdbc.queryForObject("SELECT id FROM analysis_snapshot WHERE user_id=?", Long.class, id);
		jdbc.update("INSERT INTO ai_job(owner_id,snapshot_id,feature,status,idempotency_key) VALUES (?,?,'BRIEFING','SUCCEEDED','withdraw-job')", id, snapshot);
		long job = jdbc.queryForObject("SELECT id FROM ai_job WHERE owner_id=?", Long.class, id);
		jdbc.update("INSERT INTO ai_result(ai_job_id,body) VALUES (?, '{}')", job);
		jdbc.update("INSERT INTO ai_call_log(ai_job_id) VALUES (?)", job);
		jdbc.update("INSERT INTO experiment(owner_id,job_role_id,task,budget_minutes,status,before_snapshot_id) VALUES (?,1,'private',10,'PLANNED',?)", id, snapshot);
		long experiment = jdbc.queryForObject("SELECT id FROM experiment WHERE owner_id=?", Long.class, id);
		jdbc.update("INSERT INTO retrospective(experiment_id,actual) VALUES (?,'private')", experiment);
		jdbc.update("INSERT INTO post(author_id,board_type,experiment_id,title,body,visibility) VALUES (?,'FREE',?,'post','body','PUBLIC')", id, experiment);
		long postId = jdbc.queryForObject("SELECT id FROM post WHERE author_id=?", Long.class, id);
		jdbc.update("INSERT INTO comment(post_id,author_id,body) VALUES (?,?,'comment')", postId, id);
		Cookie fresh = mvc.perform(get("/api/auth/csrf").session(first)).andReturn().getResponse().getCookie("XSRF-TOKEN");
		mvc.perform(delete("/api/users/me").session(first).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue()).contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"wrong\"}"))
				.andExpect(status().isBadRequest());
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM experience WHERE user_id=?", Integer.class, id));
		mvc.perform(delete("/api/users/me").session(first).cookie(fresh).header("X-XSRF-TOKEN", fresh.getValue()).contentType(MediaType.APPLICATION_JSON).content("{\"password\":\"Password123!\"}"))
				.andExpect(status().isNoContent());
		assertTrue(first.isInvalid());
		mvc.perform(get("/api/users/me").session(second)).andExpect(status().isUnauthorized());
		assertTrue(second.isInvalid());
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM experience WHERE user_id=?", Integer.class, id));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM analysis_snapshot WHERE user_id=?", Integer.class, id));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM experiment WHERE owner_id=?", Integer.class, id));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE owner_id=?", Integer.class, id));
		assertEquals(0, jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id=?", Integer.class, job));
		assertEquals("탈퇴한 사용자", jdbc.queryForObject("SELECT nickname FROM users WHERE id=?", String.class, id));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM post WHERE id=? AND experiment_id IS NULL", Integer.class, postId));
		assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM comment WHERE post_id=?", Integer.class, postId));
		Cookie last = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		mvc.perform(post("/api/auth/login").cookie(last).header("X-XSRF-TOKEN", last.getValue()).contentType(MediaType.APPLICATION_JSON).content(credentials)).andExpect(status().isUnauthorized());
	}
}
