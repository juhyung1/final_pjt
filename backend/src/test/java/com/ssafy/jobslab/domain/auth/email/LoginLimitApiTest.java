package com.ssafy.jobslab.domain.auth.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import com.ssafy.jobslab.global.error.ApiException;

/** 로그인 실패 제한: 한 접속 주소에서 같은 아이디로 10분에 10번 실패하면 429 LOGIN_LIMIT. */
class LoginLimitApiTest extends EmailApiSupport {

	@Autowired MailRequestLimiter limiter;

	/** 앞의 시도가 끝나기 전에 다음 시도를 시작한다. 모두 겹친 채로 마지막 시도까지 간다. */
	private String loginWhileRunning(int running, String loginId) {
		return limiter.limitLogin(loginId, "10.0.0.9",
				() -> running == 0 ? "성공" : loginWhileRunning(running - 1, loginId));
	}

	@Test
	void 끝나지_않은_시도도_세어_한꺼번에_보내도_열_번을_넘지_못한다() {
		String email = newEmail();
		assertThat(loginWhileRunning(9, email)).isEqualTo("성공");
		assertThatThrownBy(() -> loginWhileRunning(10, email)).isInstanceOf(ApiException.class)
				.hasMessageContaining("로그인을 여러 번 실패했어요");
	}

	@Test
	void 성공한_시도는_끝나면_세지_않는다() {
		String email = newEmail();
		for (int i = 0; i < 11; i++)
			assertThat(loginWhileRunning(0, email)).isEqualTo("성공");
	}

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
