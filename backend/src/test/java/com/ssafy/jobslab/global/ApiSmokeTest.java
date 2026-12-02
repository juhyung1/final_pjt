package com.ssafy.jobslab.global;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import java.util.List;
import jakarta.servlet.http.Cookie;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiSmokeTest {

	@Autowired
	MockMvc mockMvc;

	@Test
	void health는_로그인_없이_200() throws Exception {
		mockMvc.perform(get("/api/health"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("UP"));
	}

	@Test
	void 로컬_프론트엔드_IP_주소에서_보낸_요청을_허용한다() throws Exception {
		mockMvc.perform(get("/api/health").header("Origin", "http://127.0.0.1:5173"))
				.andExpect(status().isOk())
				.andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
						.string("Access-Control-Allow-Origin", "http://127.0.0.1:5173"));
	}

	@Test
	void 로그인_없이_보호된_API를_부르면_401_JSON() throws Exception {
		mockMvc.perform(get("/api/experiences"))
				.andExpect(status().isUnauthorized())
				.andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
				.andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
				.andExpect(jsonPath("$.message").isNotEmpty())
				.andExpect(jsonPath("$.requestId").isNotEmpty());
	}

	@Test
	void 첫_GET_응답이_XSRF_TOKEN_쿠키를_내려준다() throws Exception {
		mockMvc.perform(get("/api/health"))
				.andExpect(cookie().exists("XSRF-TOKEN"))
				.andExpect(cookie().httpOnly("XSRF-TOKEN", false));
	}

	@Test
	void CSRF_토큰_없는_변경_요청은_403_JSON() throws Exception {
		mockMvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
				.andExpect(status().isForbidden())
				.andExpect(jsonPath("$.code").value("FORBIDDEN"));
	}

	@Test
	void csrf_엔드포인트는_쿠키를_발급한다() throws Exception {
		mockMvc.perform(get("/api/auth/csrf"))
				.andExpect(status().isNoContent())
				.andExpect(cookie().exists("XSRF-TOKEN"));
	}

	@Test
	@WithMockUser
	void 모든_변경_요청은_csrf를_검사한다() throws Exception {
		mockMvc.perform(patch("/api/experiences/1")).andExpect(status().isForbidden());
		mockMvc.perform(delete("/api/experiences/1")).andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(roles = "USER")
	void 일반_사용자는_관리자_API에_접근할_수_없다() throws Exception {
		mockMvc.perform(get("/api/admin/users")).andExpect(status().isForbidden());
	}

	@Test
	@WithMockUser(roles = "ADMIN")
	void 관리자는_관리자_API의_권한_검사를_통과한다() throws Exception {
		// JOB-59에서 회원 목록 API가 생겨 404 대신 200 페이지를 받는다.
		mockMvc.perform(get("/api/admin/users")).andExpect(status().isOk())
				.andExpect(jsonPath("$.content").isArray());
	}

	@Test
	void 로그인하지_않은_사용자는_관리자_API에_접근할_수_없다() throws Exception {
		mockMvc.perform(get("/api/admin/users")).andExpect(status().isUnauthorized());
	}

	@Test
	void csrf_쿠키로_로그아웃하면_세션이_무효화된다() throws Exception {
		MockHttpSession session = new MockHttpSession();
		var context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(new UsernamePasswordAuthenticationToken("user", null,
				List.of(new SimpleGrantedAuthority("ROLE_USER"))));
		session.setAttribute("SPRING_SECURITY_CONTEXT", context);
		Cookie csrf = mockMvc.perform(get("/api/auth/csrf").session(session))
				.andReturn().getResponse().getCookie("XSRF-TOKEN");
		mockMvc.perform(post("/api/auth/logout").session(session).cookie(csrf)
				.header("X-XSRF-TOKEN", csrf.getValue()))
				.andExpect(status().isNoContent());
		org.junit.jupiter.api.Assertions.assertTrue(session.isInvalid());
		mockMvc.perform(get("/api/experiences")).andExpect(status().isUnauthorized());
	}

}
