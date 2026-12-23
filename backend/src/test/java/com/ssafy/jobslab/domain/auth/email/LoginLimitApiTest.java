package com.ssafy.jobslab.domain.auth.email;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/** 로그인 실패 제한: 한 접속 주소에서 같은 아이디로 10분에 10번 실패하면 429 LOGIN_LIMIT. */
class LoginLimitApiTest extends EmailApiSupport {

	private ResultActions loginFrom(String address, String loginId, String password) throws Exception {
		Cookie csrf = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
		return mvc.perform(post("/api/auth/login").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
				.with(request -> {
					request.setRemoteAddr(address);
					return request;
				}).contentType(MediaType.APPLICATION_JSON)
				.content("{\"loginId\":\"" + loginId + "\",\"password\":\"" + password + "\"}"));
	}

	private void failTimes(int times, String address, String loginId) throws Exception {
		for (int i = 0; i < times; i++)
			loginFrom(address, loginId, "Wrong123!").andExpect(status().isUnauthorized())
					.andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
	}

	@Test
	void 열_번_실패하면_맞는_비밀번호도_429이고_다른_접속_주소와_10분_뒤에는_로그인된다() throws Exception {
		String email = newEmail();
		member(email, PASSWORD, true, "ACTIVE");
		failTimes(9, "10.0.0.1", email);
		loginFrom("10.0.0.1", email, PASSWORD).andExpect(status().isOk());
		// 대소문자를 바꿔도 같은 아이디로 센다
		failTimes(1, "10.0.0.1", email.toUpperCase());
		loginFrom("10.0.0.1", email, PASSWORD).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("LOGIN_LIMIT"));
		loginFrom("10.0.0.2", email, PASSWORD).andExpect(status().isOk());
		ageRequests(11);
		loginFrom("10.0.0.1", email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void 없는_아이디도_똑같이_막고_같은_접속_주소의_다른_회원은_로그인된다() throws Exception {
		String email = newEmail();
		member(email, PASSWORD, true, "ACTIVE");
		String missing = newEmail();
		failTimes(10, "10.0.0.3", missing);
		loginFrom("10.0.0.3", missing, PASSWORD).andExpect(status().isTooManyRequests());
		loginFrom("10.0.0.3", email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void 로그인_실패는_메일_요청_한도를_깎지_않는다() throws Exception {
		// 한 접속 주소의 메일 요청 한도는 한 시간 60번이다. 실패 58번 뒤에 세 번 보내면, 함께 셀 때는 셋째가 막힌다.
		for (int i = 0; i < 58; i++)
			failTimes(1, "127.0.0.1", newEmail());
		for (int i = 0; i < 3; i++)
			sendCode(newEmail()).andExpect(status().is2xxSuccessful());
	}
}
