package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.email.VerifiedSignup;

/** 12/21 QA: 닉네임 중복을 막는다. 탈퇴하지 않은 다른 회원과 같으면(앞뒤 공백·대소문자 무시) 409 NICKNAME_DUPLICATE. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class NicknameDuplicateTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;

	long me;

	@BeforeEach
	void setup() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES "
				+ "('nick-me','x','나','내별명'),('nick-other@example.com','x','남','DevKim')");
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, status) VALUES ('nick-gone','x','','떠난별명','WITHDRAWN')");
		me = db.queryForObject("SELECT id FROM users WHERE login_id='nick-me'", Long.class);
	}

	/** 실제 CSRF 쿠키를 싣는다(ProfileExploreGoalTest 와 같은 이유로 spring-security-test 의 csrf() 를 쓰지 않는다). */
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
		var principal = new AuthController.UserResponse(me, "nick-me", "내별명", "USER");
		return authentication(UsernamePasswordAuthenticationToken.authenticated(principal, null,
				List.of(new SimpleGrantedAuthority("ROLE_USER"))));
	}

	ResultActions signup(String name, String nickname) throws Exception {
		String loginId = name + "@example.com";
		String body = "{\"loginId\":\"" + loginId + "\",\"password\":\"Password123!\",\"name\":\"이름\",\"nickname\":\"" + nickname
				+ "\",\"agreeTerms\":true,\"agreePrivacy\":true}";
		return mvc.perform(post("/api/users").session(VerifiedSignup.session(loginId)).with(csrf())
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions rename(String nickname) throws Exception {
		return mvc.perform(patch("/api/users/me").with(asMe()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"nickname\":\"" + nickname + "\"}"));
	}

	ResultActions check(String nickname) throws Exception {
		return mvc.perform(post("/api/auth/nickname/check").with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"nickname\":\"" + nickname + "\"}"));
	}

	@Test
	void 비회원도_닉네임_확인을_할_수_있고_가입과_같은_규칙이다() throws Exception {
		for (String taken : List.of("내별명", "  내별명 ", "devkim", "탈퇴한 사용자")) {
			check(taken).andExpect(status().isOk()).andExpect(jsonPath("$.available").value(false));
		}
		for (String free : List.of("떠난별명", "아무도안쓴별명")) {
			check(free).andExpect(status().isOk()).andExpect(jsonPath("$.available").value(true));
		}
		check("  ").andExpect(status().isBadRequest());
		check("가".repeat(51)).andExpect(status().isBadRequest());
	}

	@Test
	void 가입할_때_다른_회원과_같은_닉네임은_409() throws Exception {
		for (String taken : List.of("내별명", "  내별명 ", "devkim", "탈퇴한 사용자")) {
			signup("nick-new", taken).andExpect(status().isConflict())
					.andExpect(jsonPath("$.code").value("NICKNAME_DUPLICATE"))
					.andExpect(jsonPath("$.fieldErrors[0].field").value("nickname"));
		}
		assertThat(db.queryForObject("SELECT COUNT(*) FROM users WHERE login_id='nick-new@example.com'", Integer.class)).isZero();
		// 탈퇴한 회원이 쓰던 닉네임은 다시 쓸 수 있다. 앞뒤 공백은 떼고 저장한다
		signup("nick-new", " 떠난별명 ").andExpect(status().isCreated());
		assertThat(db.queryForObject("SELECT nickname FROM users WHERE login_id='nick-new@example.com'", String.class)).isEqualTo("떠난별명");
	}

	@Test
	void 아이디와_닉네임이_모두_겹치면_아이디_중복을_먼저_알린다() throws Exception {
		signup("nick-other", "내별명").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("LOGIN_ID_DUPLICATE"));
	}

	@Test
	void 닉네임을_바꿀_때_다른_회원과_같으면_409_자기_닉네임은_그대로_저장된다() throws Exception {
		rename("DEVKIM").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NICKNAME_DUPLICATE"));
		assertThat(db.queryForObject("SELECT nickname FROM users WHERE id=?", String.class, me)).isEqualTo("내별명");
		rename("내별명").andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("내별명"));
		rename(" 새별명 ").andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("새별명"));
	}

	@Test
	void 검사_전부터_겹친_닉네임도_그대로_보내면_학습_단계를_저장할_수_있다() throws Exception {
		// 중복 검사(12/21) 전에 가입해 다른 회원과 닉네임이 같은 경우. 화면은 학습 단계만 바꿔도 닉네임을 같이 보낸다.
		db.update("UPDATE users SET nickname='내별명' WHERE login_id='nick-other@example.com'");
		mvc.perform(patch("/api/users/me").with(asMe()).with(csrf()).contentType(MediaType.APPLICATION_JSON)
				.content("{\"nickname\":\" 내별명 \",\"learningStage\":\"취업 준비\"}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.nickname").value("내별명"));
		assertThat(db.queryForObject("SELECT learning_stage FROM user_profile WHERE user_id=?", String.class, me))
				.isEqualTo("취업 준비");
		// 다른 회원과 같은 닉네임으로 바꾸는 것은 여전히 막는다
		db.update("UPDATE users SET nickname='새별명' WHERE login_id='nick-other@example.com'");
		rename("새별명").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("NICKNAME_DUPLICATE"));
	}
}
