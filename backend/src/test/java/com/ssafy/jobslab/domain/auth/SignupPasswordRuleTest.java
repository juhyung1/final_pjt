package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.servlet.http.Cookie;

import org.hamcrest.Matchers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.email.VerifiedSignup;

/**
 * 12/21 QA 3차: 가입 비밀번호는 8~20자, 영어(대소문자 상관없음, 12/22 완화)·숫자·특수문자를 하나 이상씩, ASCII 키보드 글자(공백 제외)만 쓴다.
 * 이 규칙은 가입(POST /api/users)에만 건다. 규칙 전에 가입한 회원(비밀번호가 규칙에 안 맞는다)은 그대로 로그인·탈퇴할 수 있어야 한다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class SignupPasswordRuleTest {

	/** 공백을 뺀 ASCII 특수문자 32개. */
	static final String SPECIALS = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired PasswordEncoder encoder;

	static String json(String s) {
		StringBuilder out = new StringBuilder("\"");
		for (char c : s.toCharArray()) {
			if (c == '\\' || c == '"') out.append('\\').append(c);
			else if (c < 0x20) out.append(String.format("\\u%04x", (int) c)); // JSON 은 제어 문자를 그대로 못 받는다
			else out.append(c);
		}
		return out.append('"').toString();
	}

	static String email(String name) {
		return name + "@example.com";
	}

	ResultActions signup(String name, String password) throws Exception {
		String loginId = email(name);
		Cookie csrf = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		String body = "{\"loginId\":" + json(loginId) + ",\"password\":" + json(password)
				+ ",\"name\":\"이름\",\"nickname\":" + json("별명-" + loginId) + ",\"agreeTerms\":true,\"agreePrivacy\":true}";
		return mvc.perform(post("/api/users").session(VerifiedSignup.session(loginId)).cookie(csrf)
				.header("X-XSRF-TOKEN", csrf.getValue()).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	int userCount(String name) {
		return db.queryForObject("SELECT COUNT(*) FROM users WHERE login_id=?", Integer.class, email(name));
	}

	@Test
	void 규칙을_어긴_비밀번호는_400이고_회원이_만들어지지_않는다() throws Exception {
		Map<String, String> violations = new LinkedHashMap<>();
		violations.put("7자", "Abcde1!");
		violations.put("21자", "Abcdefghijklmnopq12!@");
		violations.put("영어 없음", "12345678!");
		violations.put("숫자 없음", "Abcdefgh!");
		violations.put("특수문자 없음", "Abcdefgh1");
		violations.put("공백 포함", "Abcd efg1!");
		violations.put("앞 공백", " Abcdefg1!");
		violations.put("한글 포함", "Abcdefg1!가");
		violations.put("한글만 8자", "가나다라마바사아");
		violations.put("이모지 포함", "Abcdefg1!😀");
		violations.put("악센트 문자", "Abcdefg1!é");
		violations.put("탭 포함", "Abcdefg1!\t");
		violations.put("DEL 포함", "Abcdefg1!\u007f");
		violations.put("공백 8자", "        ");
		violations.put("옛 규칙의 비밀번호", "password123");
		int n = 0;
		for (var violation : violations.entrySet()) {
			String loginId = "pw-bad-" + n++;
			signup(loginId, violation.getValue()).andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
					.andExpect(jsonPath("$.fieldErrors[?(@.field == 'password')]").isNotEmpty());
			assertThat(userCount(loginId)).as(violation.getKey()).isZero();
		}
	}

	@Test
	void 길이와_글자가_함께_어긋나도_password_칸_오류로_규칙을_알려_준다() throws Exception {
		signup("pw-both", "abc").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.fieldErrors[?(@.field == 'password')].reason")
						.value(Matchers.everyItem(Matchers.containsString("8자 이상 20자 이하"))));
		assertThat(userCount("pw-both")).isZero();
	}

	@Test
	void 규칙을_지킨_8자와_20자는_가입된다() throws Exception {
		String eight = "Abcdef1!";
		String twenty = "Abcdefghijklmnop12!@";
		assertThat(eight).hasSize(8);
		assertThat(twenty).hasSize(20);
		signup("pw-8", eight).andExpect(status().isCreated());
		signup("pw-20", twenty).andExpect(status().isCreated());
		assertThat(userCount("pw-8")).isEqualTo(1);
		assertThat(userCount("pw-20")).isEqualTo(1);
		signup("pw-lower", "abcdefg1!").andExpect(status().isCreated());
		signup("pw-upper", "ABCDEFG1!").andExpect(status().isCreated());
		signup("pw-one-letter", "a234567!").andExpect(status().isCreated());
		// 저장된 것은 해시이고, 가입한 비밀번호로 확인된다
		String hash = db.queryForObject("SELECT password_hash FROM users WHERE login_id=?", String.class, email("pw-20"));
		assertThat(encoder.matches(twenty, hash)).isTrue();
	}

	@Test
	void 특수문자_32개는_모두_쓸_수_있다() throws Exception {
		assertThat(SPECIALS).hasSize(32);
		for (int i = 0; i < SPECIALS.length(); i++) {
			String loginId = "pw-sp-" + i;
			signup(loginId, "Abcd123" + SPECIALS.charAt(i)).andExpect(status().isCreated());
			assertThat(userCount(loginId)).isEqualTo(1);
		}
	}

	/** 규칙 전에 가입한 회원을 흉내 낸다: 앱의 PasswordEncoder 로 만든 해시를 DB 에 직접 넣는다. */
	void insertLegacyMember(String loginId, String password) {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?,?,?,?)",
				loginId, encoder.encode(password), "옛회원", "옛별명-" + loginId);
	}

	MockHttpSession login(String loginId, String password) throws Exception {
		Cookie csrf = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		var result = mvc.perform(post("/api/auth/login").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"loginId\":" + json(loginId) + ",\"password\":" + json(password) + "}"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.loginId").value(loginId)).andReturn();
		return (MockHttpSession) result.getRequest().getSession(false);
	}

	ResultActions withdraw(MockHttpSession session, String password) throws Exception {
		Cookie csrf = mvc.perform(get("/api/auth/csrf").session(session)).andReturn().getResponse().getCookie("XSRF-TOKEN");
		return mvc.perform(delete("/api/users/me").session(session).cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.contentType(MediaType.APPLICATION_JSON).content("{\"password\":" + json(password) + "}"));
	}

	@Test
	void 옛_규칙으로_가입한_회원도_로그인하고_탈퇴할_수_있다() throws Exception {
		// 소문자·숫자뿐(대문자·특수문자 없음), 30자 넘는 소문자, 20자 넘는 혼합 비밀번호(72바이트 안)
		String[][] legacy = {
				{"legacy-simple", "password123"},
				{"legacy-long", "abcdefghijklmnopqrstuvwxyzabcdefg"},
				{"legacy-mixed", "OldPassword-With-Many-Chars-123!"},
		};
		for (String[] member : legacy) {
			insertLegacyMember(member[0], member[1]);
		}
		for (String[] member : legacy) {
			// 이 비밀번호들은 새 가입 규칙으로는 가입할 수 없다
			signup(member[0] + "-new", member[1]).andExpect(status().isBadRequest());
			MockHttpSession session = login(member[0], member[1]);
			withdraw(session, member[1]).andExpect(status().isNoContent());
			assertThat(db.queryForObject("SELECT status FROM users WHERE login_id=?", String.class, member[0]))
					.isEqualTo("WITHDRAWN");
		}
	}
}
