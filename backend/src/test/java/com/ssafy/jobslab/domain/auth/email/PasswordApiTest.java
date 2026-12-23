package com.ssafy.jobslab.domain.auth.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockHttpSession;

/** 비밀번호 찾기(한 번용 10분 링크)와 마이페이지 변경, 다른 로그인 세션 끊기. */
@ExtendWith(OutputCaptureExtension.class)
class PasswordApiTest extends EmailApiSupport {

	private String resetTokenFor(String email) throws Exception {
		forgot(email).andExpect(status().isOk());
		return mail.lastToken();
	}

	private int tokens(long userId) {
		return db.queryForObject("SELECT COUNT(*) FROM password_reset_token WHERE user_id = ? AND used_at IS NULL",
				Integer.class, userId);
	}

	@Test
	void 가입한_주소와_모르는_주소의_응답이_같고_가입한_주소에만_메일이_간다() throws Exception {
		String email = newEmail();
		member(email, PASSWORD, true, "ACTIVE");
		String known = forgot("  " + email.toUpperCase(Locale.ROOT)).andExpect(status().isOk()).andReturn()
				.getResponse().getContentAsString();
		assertThat(mail.sent).hasSize(1);
		assertThat(mail.last().to()).isEqualTo(email);
		String unknown = forgot(newEmail()).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		assertThat(unknown).isEqualTo(known);
		assertThat(mail.sent).hasSize(1);
		// 제한도 똑같이 걸린다
		String stranger = newEmail();
		forgot(stranger).andExpect(status().isOk());
		forgot(stranger).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("MAIL_COOLDOWN"));
		forgot(email).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("MAIL_COOLDOWN"));
	}

	@Test
	void 인증하지_않은_옛_계정_구글_가입_탈퇴_회원에게는_링크를_보내지_않는다() throws Exception {
		String unverified = newEmail();
		member(unverified, PASSWORD, false, "ACTIVE");
		String google = newEmail();
		member(google, "", true, "ACTIVE");
		String withdrawn = newEmail();
		member(withdrawn, PASSWORD, true, "WITHDRAWN");
		for (String email : new String[] { unverified, google, withdrawn }) {
			forgot(email).andExpect(status().isOk()).andExpect(jsonPath("$.cooldownSeconds").value(60));
		}
		assertThat(mail.sent).isEmpty();
	}

	@Test
	void 링크로_한_번만_바꾸고_주소는_설정한_사이트만_쓴다(CapturedOutput output) throws Exception {
		String email = newEmail();
		long id = member(email, PASSWORD, true, "ACTIVE");
		// Host 헤더를 바꿔 보내도 링크는 설정(app.base-url)의 주소다
		send(post("/api/auth/password/forgot").header("Host", "evil.example.net"), null,
				"{\"email\":\"" + email + "\"}").andExpect(status().isOk());
		assertThat(mail.last().text()).contains("http://localhost:5173/reset-password#token=")
				.doesNotContain("evil.example.net");
		String token = mail.lastToken();
		assertThat(db.queryForObject("SELECT token_hash FROM password_reset_token WHERE user_id = ?", String.class, id))
				.isNotEqualTo(token).isEqualTo(Secrets.sha256(token));
		assertThat(db.queryForObject("SELECT expires_at FROM password_reset_token WHERE user_id = ?",
				LocalDateTime.class, id)).isBetween(LocalDateTime.now().plusMinutes(9),
						LocalDateTime.now().plusMinutes(10).plusSeconds(1));
		assertThat(mail.last().text()).contains("링크는 10분 동안 한 번만 쓸 수 있어요");
		checkToken(token).andExpect(status().isNoContent());
		// 규칙에 안 맞는 새 비밀번호는 링크를 쓰지 않고 거절한다
		reset(token, "weak").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("password"));
		reset(token, NEW_PASSWORD).andExpect(status().isNoContent());
		login(email, PASSWORD).andExpect(status().isUnauthorized());
		login(email, NEW_PASSWORD).andExpect(status().isOk());
		reset(token, "Another789!").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_RESET_TOKEN"));
		checkToken(token).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_RESET_TOKEN"));
		assertThat(output).doesNotContain(token).doesNotContain(NEW_PASSWORD).doesNotContain(email);
	}

	@Test
	void 만료된_링크와_모르는_토큰과_새로_받기_전_링크는_못_쓴다() throws Exception {
		String email = newEmail();
		long id = member(email, PASSWORD, true, "ACTIVE");
		String expired = resetTokenFor(email);
		db.update("UPDATE password_reset_token SET expires_at = ? WHERE user_id = ?", LocalDateTime.now().minusSeconds(1), id);
		checkToken(expired).andExpect(status().isBadRequest());
		reset(expired, NEW_PASSWORD).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_RESET_TOKEN"));
		reset("no-such-token", NEW_PASSWORD).andExpect(status().isBadRequest());

		ageRequests(2);
		String older = resetTokenFor(email);
		ageRequests(2);
		String newer = resetTokenFor(email);
		assertThat(tokens(id)).isEqualTo(1);
		checkToken(older).andExpect(status().isBadRequest());
		checkToken(newer).andExpect(status().isNoContent());
		login(email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void 링크를_받은_뒤_탈퇴하면_링크를_못_쓴다() throws Exception {
		String email = newEmail();
		long id = member(email, PASSWORD, true, "ACTIVE");
		String token = resetTokenFor(email);
		db.update("UPDATE users SET status = 'WITHDRAWN' WHERE id = ?", id);
		reset(token, NEW_PASSWORD).andExpect(status().isBadRequest());
	}

	@Test
	void 링크로_바꾸면_로그인해_있던_기기가_모두_끊긴다() throws Exception {
		String email = newEmail();
		member(email, PASSWORD, true, "ACTIVE");
		MockHttpSession first = loggedIn(email, PASSWORD);
		MockHttpSession second = loggedIn(email, PASSWORD);
		me(first).andExpect(status().isOk());
		reset(resetTokenFor(email), NEW_PASSWORD).andExpect(status().isNoContent());
		me(first).andExpect(status().isUnauthorized());
		me(second).andExpect(status().isUnauthorized());
		assertThat(first.isInvalid()).isTrue();
		assertThat(second.isInvalid()).isTrue();
		me(loggedIn(email, NEW_PASSWORD)).andExpect(status().isOk());
	}

	@Test
	void 마이페이지_변경은_이_기기만_남기고_남은_링크를_없앤다() throws Exception {
		String email = newEmail();
		long id = member(email, PASSWORD, true, "ACTIVE");
		MockHttpSession current = loggedIn(email, PASSWORD);
		MockHttpSession other = loggedIn(email, PASSWORD);
		String token = resetTokenFor(email);

		change(current, "Wrong999!", NEW_PASSWORD).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("CURRENT_PASSWORD_MISMATCH"))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("currentPassword"));
		change(current, PASSWORD, "weak").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("newPassword"));
		assertThat(tokens(id)).isEqualTo(1);

		String before = current.getId();
		change(current, PASSWORD, NEW_PASSWORD).andExpect(status().isNoContent());
		assertThat(current.getId()).isNotEqualTo(before);
		me(current).andExpect(status().isOk());
		me(other).andExpect(status().isUnauthorized());
		assertThat(tokens(id)).isZero();
		reset(token, "Another789!").andExpect(status().isBadRequest());
		login(email, PASSWORD).andExpect(status().isUnauthorized());
		login(email, NEW_PASSWORD).andExpect(status().isOk());
	}

	@Test
	void 이메일_전에_만든_아이디_회원은_그_아이디로_로그인하고_바꿀_수_있다() throws Exception {
		String plain = unique();
		member(plain, "password123", false, "ACTIVE");
		MockHttpSession session = loggedIn(plain, "password123");
		change(session, "password123", NEW_PASSWORD).andExpect(status().isNoContent());
		login(plain, NEW_PASSWORD).andExpect(status().isOk()).andExpect(jsonPath("$.loginId").value(plain));
		// 비밀번호 찾기는 이메일 형식 입력만 받는다
		forgot(plain).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_EMAIL"));
	}

	@Test
	void 비밀번호가_없는_구글_회원은_변경이_거절되고_비회원은_401이다() throws Exception {
		String loginId = "google_" + unique();
		long id = member(loginId, "", false, "ACTIVE");
		var principal = new com.ssafy.jobslab.domain.auth.AuthController.UserResponse(id, loginId, "구글", "USER");
		var authentication = org.springframework.security.authentication.UsernamePasswordAuthenticationToken
				.authenticated(principal, null, java.util.List.of());
		send(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/users/me/password")
				.with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors
						.authentication(authentication)),
				null, "{\"currentPassword\":\"anything\",\"newPassword\":\"" + NEW_PASSWORD + "\"}")
				.andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PASSWORD_NOT_SUPPORTED"));
		send(post("/api/users/me/password/check").with(org.springframework.security.test.web.servlet.request
				.SecurityMockMvcRequestPostProcessors.authentication(authentication)),
				null, "{\"currentPassword\":\"anything\"}")
				.andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("PASSWORD_NOT_SUPPORTED"));
		assertThat(db.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, id)).isEmpty();
		change(new MockHttpSession(), PASSWORD, NEW_PASSWORD).andExpect(status().isUnauthorized());
	}

	@Test
	void 메일_설정이_없으면_비밀번호_찾기는_준비_중이다() throws Exception {
		mail.ready = false;
		forgot(newEmail()).andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.code").value("MAIL_NOT_CONFIGURED"));
	}

	@Test
	void 보내기에_실패해도_응답은_같다(CapturedOutput output) throws Exception {
		String email = newEmail();
		member(email, PASSWORD, true, "ACTIVE");
		mail.failing = true;
		forgot(email).andExpect(status().isOk()).andExpect(jsonPath("$.cooldownSeconds").value(60));
		assertThat(output).contains("비밀번호 재설정 메일을 보내지 못했습니다").doesNotContain(email);
	}

	@Test
	void 같은_링크를_동시에_써도_한_번만_성공한다() throws Exception {
		String email = newEmail();
		long id = member(email, PASSWORD, true, "ACTIVE");
		String token = resetTokenFor(email);
		var attempts = new ArrayList<CompletableFuture<Integer>>();
		for (int i = 0; i < 4; i++) {
			attempts.add(CompletableFuture.supplyAsync(() -> {
				try {
					return reset(token, NEW_PASSWORD).andReturn().getResponse().getStatus();
				} catch (Exception e) {
					throw new IllegalStateException(e);
				}
			}));
		}
		assertThat(attempts.stream().map(CompletableFuture::join).filter(s -> s == 204)).hasSize(1);
		assertThat(db.queryForObject("SELECT password_version FROM users WHERE id = ?", Integer.class, id)).isEqualTo(1);
	}

	private org.springframework.test.web.servlet.ResultActions checkPassword(MockHttpSession session, String current)
			throws Exception {
		return send(post("/api/users/me/password/check"), session, "{\"currentPassword\":\"" + current + "\"}");
	}

	@Test
	void 현재_비밀번호_확인은_맞으면_204_틀리면_400이고_아무것도_바꾸지_않는다() throws Exception {
		String email = newEmail();
		long id = member(email, PASSWORD, true, "ACTIVE");
		MockHttpSession session = loggedIn(email, PASSWORD);
		checkPassword(session, PASSWORD).andExpect(status().isNoContent());
		checkPassword(session, "Wrong-pass1!").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("CURRENT_PASSWORD_MISMATCH"))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("currentPassword"));
		checkPassword(session, "").andExpect(status().isBadRequest());
		assertThat(db.queryForObject("SELECT password_version FROM users WHERE id = ?", Integer.class, id)).isZero();
		me(session).andExpect(status().isOk());
	}

	@Test
	void 확인을_10번_틀리면_429이고_맞은_확인은_세지_않는다() throws Exception {
		String email = newEmail();
		member(email, PASSWORD, true, "ACTIVE");
		MockHttpSession session = loggedIn(email, PASSWORD);
		for (int i = 0; i < 9; i++) checkPassword(session, "Wrong-pass1!").andExpect(status().isBadRequest());
		for (int i = 0; i < 3; i++) checkPassword(session, PASSWORD).andExpect(status().isNoContent());
		checkPassword(session, "Wrong-pass1!").andExpect(status().isBadRequest());
		checkPassword(session, PASSWORD).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("PASSWORD_CHECK_LIMIT"));
		// 바꾸기 요청에는 이 제한을 걸지 않는다
		change(session, PASSWORD, NEW_PASSWORD).andExpect(status().isNoContent());
	}
}
