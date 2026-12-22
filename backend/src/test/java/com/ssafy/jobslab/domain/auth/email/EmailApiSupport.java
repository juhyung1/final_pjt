package com.ssafy.jobslab.domain.auth.email;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.time.LocalDateTime;
import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/**
 * 이메일 가입·비밀번호 테스트 공통. 트랜잭션 테스트를 쓰지 않아(실제로 커밋) 테스트마다 다른 주소를 만든다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(FakeMail.class)
abstract class EmailApiSupport {

	static final String PASSWORD = "Password123!";
	static final String NEW_PASSWORD = "Changed456!";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired FakeMail.Mailer mail;
	@Autowired PasswordEncoder encoder;

	@BeforeEach
	void cleanMail() {
		mail.reset();
		db.update("DELETE FROM mail_request");
	}

	static String unique() {
		return "u" + UUID.randomUUID().toString().substring(0, 12);
	}

	static String newEmail() {
		return unique() + "@example.com";
	}

	/** 실제 CSRF 쿠키를 받아 싣는다. */
	ResultActions send(MockHttpServletRequestBuilder request, MockHttpSession session, String body) throws Exception {
		Cookie csrf = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		if (session != null) request.session(session);
		if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
		return mvc.perform(request.cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue()));
	}

	ResultActions sendCode(String email) throws Exception {
		return send(post("/api/auth/email/code"), null, "{\"email\":\"" + email + "\"}");
	}

	ResultActions verify(MockHttpSession session, String email, String code) throws Exception {
		return send(post("/api/auth/email/verify"), session,
				"{\"email\":\"" + email + "\",\"code\":\"" + code + "\"}");
	}

	ResultActions register(MockHttpSession session, String loginId, String password) throws Exception {
		return send(post("/api/users"), session, "{\"loginId\":\"" + loginId + "\",\"password\":\"" + password
				+ "\",\"name\":\"이름\",\"nickname\":\"" + unique() + "\",\"agreeTerms\":true,\"agreePrivacy\":true}");
	}

	ResultActions login(String loginId, String password) throws Exception {
		return send(post("/api/auth/login"), null,
				"{\"loginId\":\"" + loginId + "\",\"password\":\"" + password + "\"}");
	}

	MockHttpSession loggedIn(String loginId, String password) throws Exception {
		var result = login(loginId, password).andReturn();
		if (result.getResponse().getStatus() != 200)
			throw new AssertionError("로그인 실패 " + result.getResponse().getStatus());
		return (MockHttpSession) result.getRequest().getSession(false);
	}

	ResultActions me(MockHttpSession session) throws Exception {
		return mvc.perform(get("/api/users/me").session(session));
	}

	ResultActions forgot(String email) throws Exception {
		return send(post("/api/auth/password/forgot"), null, "{\"email\":\"" + email + "\"}");
	}

	ResultActions checkToken(String token) throws Exception {
		return send(post("/api/auth/password/reset/check"), null, "{\"token\":\"" + token + "\"}");
	}

	ResultActions reset(String token, String password) throws Exception {
		return send(post("/api/auth/password/reset"), null,
				"{\"token\":\"" + token + "\",\"password\":\"" + password + "\"}");
	}

	ResultActions change(MockHttpSession session, String current, String next) throws Exception {
		return send(put("/api/users/me/password"), session,
				"{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\"}");
	}

	/** DB 에 직접 만든 회원. verified 면 이메일 인증으로 가입한 것처럼 둔다. hash 를 비우면 비밀번호 없는 회원이다. */
	long member(String loginId, String password, boolean verified, String status) {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, status, email_verified_at) VALUES (?,?,?,?,?,?)",
				loginId, password.isEmpty() ? "" : encoder.encode(password), "이름", unique(), status,
				verified ? LocalDateTime.now() : null);
		return db.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	/** 재전송 대기 시간이 지난 것처럼 요청 기록을 과거로 옮긴다. */
	void ageRequests(int minutes) {
		db.update("UPDATE mail_request SET created_at = ?", LocalDateTime.now().minusMinutes(minutes));
	}
}
