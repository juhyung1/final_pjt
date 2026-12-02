package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.securityContext;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** A-04 회원 권한 API (JOB-59). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "role-admin", roles = "ADMIN")
class AdminUserApiTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	long admin;
	long alice;
	long bob;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES "
				+ "('role-admin','secret-hash','운영','운영자','ADMIN'),"
				+ "('alice','secret-hash','앨리스','개발자_앨리스','USER'),"
				+ "('bob','secret-hash','밥','멘토100%','MENTOR')");
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, status) VALUES ('gone','x','탈퇴','탈퇴회원','WITHDRAWN')");
		admin = id("role-admin");
		alice = id("alice");
		bob = id("bob");
	}

	long id(String loginId) {
		return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
	}

	String role(long id) {
		return db.queryForObject("SELECT role FROM users WHERE id=?", String.class, id);
	}

	MockHttpServletRequest csrf(MockHttpServletRequest request) {
		try {
			Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void 목록은_활성_회원만_최근_가입순으로_민감정보_없이_준다() throws Exception {
		mvc.perform(get("/api/admin/users"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(3))
				.andExpect(jsonPath("$.page").value(0))
				.andExpect(jsonPath("$.size").value(20))
				.andExpect(jsonPath("$.content[0].loginId").value("bob"))
				.andExpect(jsonPath("$.content[0].role").value("MENTOR"))
				.andExpect(jsonPath("$.content[0].createdAt").exists())
				.andExpect(jsonPath("$.content[0].passwordHash").doesNotExist())
				.andExpect(jsonPath("$.content[0].name").doesNotExist())
				.andExpect(jsonPath("$.content[0].status").doesNotExist())
				.andExpect(jsonPath("$.content[?(@.loginId == 'gone')]").isEmpty());
	}

	@Test
	void 검색은_아이디와_닉네임_부분일치이고_패턴문자는_글자로_찾는다() throws Exception {
		mvc.perform(get("/api/admin/users").param("keyword", " ali "))
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].loginId").value("alice"));
		mvc.perform(get("/api/admin/users").param("keyword", "앨리스"))
				.andExpect(jsonPath("$.content[0].loginId").value("alice"));
		mvc.perform(get("/api/admin/users").param("keyword", "%"))
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].loginId").value("bob"));
		mvc.perform(get("/api/admin/users").param("keyword", "_"))
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].loginId").value("alice"));
		mvc.perform(get("/api/admin/users").param("keyword", "탈퇴"))
				.andExpect(jsonPath("$.totalElements").value(0));
		mvc.perform(get("/api/admin/users").param("keyword", "a".repeat(51)))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_KEYWORD"));
	}

	@Test
	void 페이지를_나누고_잘못된_페이지는_400() throws Exception {
		mvc.perform(get("/api/admin/users").param("page", "1").param("size", "2"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content.length()").value(1))
				.andExpect(jsonPath("$.content[0].loginId").value("role-admin"))
				.andExpect(jsonPath("$.totalElements").value(3));
		for (String[] bad : List.of(new String[] { "-1", "20" }, new String[] { "0", "0" }, new String[] { "0", "51" })) {
			mvc.perform(get("/api/admin/users").param("page", bad[0]).param("size", bad[1]))
					.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
		}
	}

	@Test
	void MENTOR_부여와_회수_같은_역할은_그대로_200() throws Exception {
		mvc.perform(patch("/api/admin/users/{id}/role", alice).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"MENTOR\"}"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.id").value(alice))
				.andExpect(jsonPath("$.role").value("MENTOR"))
				.andExpect(jsonPath("$.passwordHash").doesNotExist());
		assertThat(role(alice)).isEqualTo("MENTOR");
		mvc.perform(patch("/api/admin/users/{id}/role", alice).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"MENTOR\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.role").value("MENTOR"));
		mvc.perform(patch("/api/admin/users/{id}/role", bob).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"USER\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));
		assertThat(role(bob)).isEqualTo("USER");
	}

	@Test
	void 잘못된_role은_400_없는_회원과_탈퇴_회원은_404() throws Exception {
		for (String body : List.of("{\"role\":\"ADMIN\"}", "{\"role\":\"mentor\"}", "{\"role\":\"BOSS\"}", "{}")) {
			mvc.perform(patch("/api/admin/users/{id}/role", alice).with(this::csrf)
					.contentType(MediaType.APPLICATION_JSON).content(body))
					.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_ROLE"));
		}
		assertThat(role(alice)).isEqualTo("USER");
		mvc.perform(patch("/api/admin/users/{id}/role", 999_999).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"MENTOR\"}"))
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
		mvc.perform(patch("/api/admin/users/{id}/role", id("gone")).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"MENTOR\"}"))
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("USER_NOT_FOUND"));
	}

	@Test
	void 운영자_역할과_자기_자신은_바꿀_수_없다() throws Exception {
		mvc.perform(patch("/api/admin/users/{id}/role", admin).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"USER\"}"))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ADMIN_ROLE_LOCKED"));
		assertThat(role(admin)).isEqualTo("ADMIN");
	}

	@Test
	void 권한과_CSRF를_검사한다() throws Exception {
		String body = "{\"role\":\"MENTOR\"}";
		for (String r : List.of("USER", "MENTOR")) {
			mvc.perform(get("/api/admin/users").with(user("member").roles(r))).andExpect(status().isForbidden())
					.andExpect(jsonPath("$.code").value("FORBIDDEN"));
			mvc.perform(patch("/api/admin/users/{id}/role", alice).with(user("member").roles(r)).with(this::csrf)
					.contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
		}
		mvc.perform(get("/api/admin/users").with(anonymous())).andExpect(status().isUnauthorized());
		mvc.perform(patch("/api/admin/users/{id}/role", alice).with(anonymous()).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isUnauthorized());
		// CSRF 토큰 없이 보낸 운영자 요청은 막는다.
		mvc.perform(patch("/api/admin/users/{id}/role", alice).contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isForbidden());
		assertThat(role(alice)).isEqualTo("USER");
	}

	@Test
	void 역할이_바뀌면_기존_세션의_다음_요청부터_반영된다() throws Exception {
		// 로그인 때 세션에 저장되는 것과 같은 인증(principal = UserResponse, 권한 ROLE_USER)으로 요청한다.
		var context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
				new AuthController.UserResponse(alice, "alice", "개발자_앨리스", "USER"), null,
				List.of(new SimpleGrantedAuthority("ROLE_USER"))));
		mvc.perform(get("/api/auth/me").with(securityContext(context))).andExpect(jsonPath("$.role").value("USER"));
		mvc.perform(get("/api/admin/users").with(securityContext(context))).andExpect(status().isForbidden());

		mvc.perform(patch("/api/admin/users/{id}/role", alice).with(this::csrf)
				.contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"MENTOR\"}"))
				.andExpect(status().isOk());

		// 저장된 인증은 아직 ROLE_USER 지만, 필터가 DB 역할로 다시 만든다.
		mvc.perform(get("/api/auth/me").with(securityContext(context))).andExpect(jsonPath("$.role").value("MENTOR"));
	}

}
