package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.email.VerifiedSignup;

/** 가입 필수 약관 동의: 둘 다 동의해야 가입되고, 동의 시각이 users 에 남는다. 빠지면 400 TERMS_NOT_AGREED. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SignupTermsTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	ResultActions signup(String name, String agreements) throws Exception {
		String loginId = name + "@example.com";
		Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		String body = "{\"loginId\":\"" + loginId + "\",\"password\":\"Password123!\",\"name\":\"이름\",\"nickname\":\""
				+ name + "\"" + agreements + "}";
		return mvc.perform(post("/api/users").session(VerifiedSignup.session(loginId)).cookie(token)
				.header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	@Test
	void agreeing_to_both_records_agreement_times() throws Exception {
		signup("terms-ok", ",\"agreeTerms\":true,\"agreePrivacy\":true").andExpect(status().isCreated());
		Integer recorded = db.queryForObject("SELECT COUNT(*) FROM users WHERE login_id = 'terms-ok@example.com' "
				+ "AND terms_agreed_at IS NOT NULL AND privacy_agreed_at IS NOT NULL", Integer.class);
		assertThat(recorded).isEqualTo(1);
	}

	@Test
	void signup_without_name_is_accepted_and_stored_empty() throws Exception {
		String loginId = "no-name@example.com";
		Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		String body = "{\"loginId\":\"" + loginId + "\",\"password\":\"Password123!\",\"nickname\":\"no-name\","
				+ "\"agreeTerms\":true,\"agreePrivacy\":true}";
		mvc.perform(post("/api/users").session(VerifiedSignup.session(loginId)).cookie(token)
				.header("X-XSRF-TOKEN", token.getValue()).contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated());
		assertThat(db.queryForObject("SELECT name FROM users WHERE login_id = ?", String.class, loginId)).isEmpty();
	}

	@Test
	void name_sent_by_an_old_client_is_ignored() throws Exception {
		signup("old-client", ",\"agreeTerms\":true,\"agreePrivacy\":true").andExpect(status().isCreated());
		assertThat(db.queryForObject("SELECT name FROM users WHERE login_id = 'old-client@example.com'", String.class))
				.isEmpty();
	}

	@Test
	void missing_agreement_is_rejected_per_field() throws Exception {
		signup("terms-none", "").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("TERMS_NOT_AGREED"))
				.andExpect(jsonPath("$.fieldErrors.length()").value(2));
		signup("terms-half", ",\"agreeTerms\":true,\"agreePrivacy\":false").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("agreePrivacy"));
		Integer created = db.queryForObject(
				"SELECT COUNT(*) FROM users WHERE login_id IN ('terms-none@example.com','terms-half@example.com')",
				Integer.class);
		assertThat(created).isZero();
	}
}
