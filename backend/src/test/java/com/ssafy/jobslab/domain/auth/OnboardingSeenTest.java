package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.util.List;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

/** 12/21 QA: 온보딩(첫 둘러보기)을 봤는지를 계정(users.onboarding_seen_at)에 저장한다. PUT /api/users/me/onboarding. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class OnboardingSeenTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	long me;
	long other;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES ('onb-me','x','나','온보딩나'),('onb-other','x','남','온보딩남')");
		me = db.queryForObject("SELECT id FROM users WHERE login_id='onb-me'", Long.class);
		other = db.queryForObject("SELECT id FROM users WHERE login_id='onb-other'", Long.class);
	}

	/** 실제 CSRF 쿠키를 싣는다(NicknameDuplicateTest 와 같은 이유로 spring-security-test 의 csrf() 를 쓰지 않는다). */
	RequestPostProcessor csrf() {
		return request -> {
			try {
				Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
				request.setCookies(token);
				request.addHeader("X-XSRF-TOKEN", token.getValue());
				return request;
			} catch (Exception e) {
				throw new IllegalStateException(e);
			}
		};
	}

	RequestPostProcessor asMe() {
		var principal = new AuthController.UserResponse(me, "onb-me", "온보딩나", "USER");
		return authentication(UsernamePasswordAuthenticationToken.authenticated(principal, null,
				List.of(new SimpleGrantedAuthority("ROLE_USER"))));
	}

	Timestamp seenAt(long id) {
		return db.queryForObject("SELECT onboarding_seen_at FROM users WHERE id=?", Timestamp.class, id);
	}

	@Test
	void 새_회원은_온보딩을_안_본_것으로_나온다() throws Exception {
		mvc.perform(get("/api/auth/me").with(asMe())).andExpect(status().isOk())
				.andExpect(jsonPath("$.nickname").value("온보딩나"))
				.andExpect(jsonPath("$.onboardingSeen").value(false));
		assertThat(seenAt(me)).isNull();
	}

	@Test
	void 봤다고_남기면_me_가_true_로_바뀌고_본_시각이_저장된다() throws Exception {
		mvc.perform(put("/api/users/me/onboarding").with(asMe()).with(csrf())).andExpect(status().isOk())
				.andExpect(jsonPath("$.onboardingSeen").value(true));
		assertThat(seenAt(me)).isNotNull();
		mvc.perform(get("/api/auth/me").with(asMe())).andExpect(jsonPath("$.onboardingSeen").value(true));
	}

	@Test
	void 여러_번_불러도_같은_결과이고_처음_본_시각은_바뀌지_않는다() throws Exception {
		mvc.perform(put("/api/users/me/onboarding").with(asMe()).with(csrf())).andExpect(status().isOk());
		db.update("UPDATE users SET onboarding_seen_at = '2026-01-02 03:04:05' WHERE id=?", me);
		mvc.perform(put("/api/users/me/onboarding").with(asMe()).with(csrf())).andExpect(status().isOk())
				.andExpect(jsonPath("$.onboardingSeen").value(true));
		assertThat(seenAt(me)).isEqualTo(Timestamp.valueOf("2026-01-02 03:04:05"));
	}

	@Test
	void 내_것만_바뀌고_다른_회원은_그대로다() throws Exception {
		mvc.perform(put("/api/users/me/onboarding").with(asMe()).with(csrf())).andExpect(status().isOk());
		assertThat(seenAt(other)).isNull();
	}

	@Test
	void 비회원은_401() throws Exception {
		mvc.perform(put("/api/users/me/onboarding").with(csrf())).andExpect(status().isUnauthorized());
	}

	@Test
	void CSRF_토큰이_없으면_403_이고_저장되지_않는다() throws Exception {
		mvc.perform(put("/api/users/me/onboarding").with(asMe())).andExpect(status().isForbidden());
		assertThat(seenAt(me)).isNull();
	}

	@Test
	void 로그인_응답에도_온보딩_여부가_들어_있다() throws Exception {
		String hash = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder().encode("Password123!");
		db.update("UPDATE users SET password_hash=? WHERE id=?", hash, me);
		mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"loginId\":\"onb-me\",\"password\":\"Password123!\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.onboardingSeen").value(false));
		// 같은 트랜잭션 안에서 JDBC 로 직접 고치면 MyBatis 1차 캐시가 옛 값을 줘서, 실제 API 로 남긴다
		mvc.perform(put("/api/users/me/onboarding").with(asMe()).with(csrf())).andExpect(status().isOk());
		mvc.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"loginId\":\"onb-me\",\"password\":\"Password123!\"}"))
				.andExpect(jsonPath("$.onboardingSeen").value(true));
	}
}
