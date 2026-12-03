package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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

/** 프로필 탐색 목표(explore_goal) 값 목록 검사 (W0-08b ERD 대조, ERD user_profile.explore_goal). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ProfileExploreGoalTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	long userId;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES ('goal-user','x','목표','목표회원')");
		userId = db.queryForObject("SELECT id FROM users WHERE login_id='goal-user'", Long.class);
	}

	RequestPostProcessor me() {
		var principal = new AuthController.UserResponse(userId, "goal-user", "목표회원", "USER");
		return authentication(UsernamePasswordAuthenticationToken.authenticated(principal, null,
				List.of(new SimpleGrantedAuthority("ROLE_USER"))));
	}

	/**
	 * 실제 CSRF 쿠키를 받아 헤더에 싣는다. spring-security-test 의 csrf() 는 캐시된 컨텍스트의 CsrfFilter 저장소를
	 * 테스트용으로 바꿔 다음 테스트 클래스(AuthFlowTest 등)에서 XSRF-TOKEN 쿠키가 안 나오게 하므로 쓰지 않는다.
	 */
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

	String stored() {
		return db.queryForObject("SELECT explore_goal FROM user_profile WHERE user_id=?", String.class, userId);
	}

	@ParameterizedTest
	@ValueSource(strings = { "BROAD", "COMPARE", "PREPARE" })
	void 허용된_탐색_목표는_저장한다(String goal) throws Exception {
		mvc.perform(put("/api/users/me/profile").with(me()).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"weeklyMinutes\":120,\"exploreGoal\":\"" + goal + "\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.exploreGoal").value(goal));
		assertThat(stored()).isEqualTo(goal);
	}

	@Test
	void 탐색_목표를_보내지_않거나_빈_문자열이면_null로_저장한다() throws Exception {
		mvc.perform(put("/api/users/me/profile").with(me()).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"weeklyMinutes\":60}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.exploreGoal").doesNotExist());
		assertThat(stored()).isNull();

		// 화면(SignupView·MyPageView)은 고르지 않으면 빈 문자열을 보낸다
		mvc.perform(put("/api/users/me/profile").with(me()).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"exploreGoal\":\"\"}"))
				.andExpect(status().isOk());
		assertThat(stored()).isNull();
	}

	@ParameterizedTest
	@ValueSource(strings = { "EXPLORE", "broad", " BROAD", "아무거나" })
	void 목록_밖의_값은_400_INVALID_EXPLORE_GOAL이고_저장하지_않는다(String goal) throws Exception {
		mvc.perform(put("/api/users/me/profile").with(me()).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"exploreGoal\":\"COMPARE\"}"))
				.andExpect(status().isOk());

		mvc.perform(put("/api/users/me/profile").with(me()).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content("{\"weeklyMinutes\":30,\"exploreGoal\":\"" + goal + "\"}"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_EXPLORE_GOAL"));
		assertThat(stored()).isEqualTo("COMPARE");
	}
}
