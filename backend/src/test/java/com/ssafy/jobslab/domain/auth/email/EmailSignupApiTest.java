package com.ssafy.jobslab.domain.auth.email;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDateTime;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.mock.web.MockHttpSession;

/** 이메일 가입: 인증 번호(한 번용·10분·5번), 다시 보내기 제한, 서버의 인증 강제, 이메일 아이디 로그인. */
@ExtendWith(OutputCaptureExtension.class)
class EmailSignupApiTest extends EmailApiSupport {

	private String codeFor(String email) throws Exception {
		sendCode(email).andExpect(status().isOk());
		return mail.lastCode();
	}

	private static String wrong(String code) {
		return code.equals("000000") ? "000001" : "000000";
	}

	private int users(String loginId) {
		return db.queryForObject("SELECT COUNT(*) FROM users WHERE login_id = ?", Integer.class, loginId);
	}

	@Test
	void 인증한_이메일로_가입하면_소문자로_저장되고_대소문자와_상관없이_로그인한다() throws Exception {
		String email = newEmail();
		String typed = "  " + email.toUpperCase(Locale.ROOT) + " ";
		sendCode(typed).andExpect(status().isOk()).andExpect(jsonPath("$.cooldownSeconds").value(60));
		assertThat(mail.last().to()).isEqualTo(email);
		MockHttpSession session = new MockHttpSession();
		verify(session, typed, mail.lastCode()).andExpect(status().isNoContent());
		register(session, typed, PASSWORD).andExpect(status().isCreated()).andExpect(jsonPath("$.loginId").value(email));
		assertThat(db.queryForObject("SELECT COUNT(*) FROM users WHERE login_id = ? AND email_verified_at IS NOT NULL",
				Integer.class, email)).isEqualTo(1);
		login(email, PASSWORD).andExpect(status().isOk());
		login(" " + email.toUpperCase(Locale.ROOT), PASSWORD).andExpect(status().isOk())
				.andExpect(jsonPath("$.loginId").value(email));
		// 인증 표시는 가입에 한 번 쓰면 사라진다
		register(session, email, PASSWORD).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
	}

	@Test
	void 인증하지_않았거나_다른_주소를_인증한_가입은_서버가_거절한다() throws Exception {
		String email = newEmail();
		register(new MockHttpSession(), email, PASSWORD).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("loginId"));
		register(null, email, PASSWORD).andExpect(status().isBadRequest());
		String other = newEmail();
		register(VerifiedSignup.session(other), email, PASSWORD).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("EMAIL_NOT_VERIFIED"));
		assertThat(users(email)).isZero();
	}

	@Test
	void 이메일_형식이_아니면_가입도_번호_요청도_안_된다() throws Exception {
		for (String bad : new String[] { "plain-id", "a@b", "a b@example.com", "@example.com", "a@example..com",
				"a".repeat(95) + "@example.com" }) {
			sendCode(bad).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_EMAIL"))
					.andExpect(jsonPath("$.fieldErrors[0].field").value("email"));
			register(VerifiedSignup.session(bad), bad, PASSWORD).andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("INVALID_EMAIL"))
					.andExpect(jsonPath("$.fieldErrors[0].field").value("loginId"));
		}
		assertThat(mail.sent).isEmpty();
	}

	@Test
	void 긴_이메일도_100자까지_가입하고_로그인한다() throws Exception {
		String email = "a".repeat(100 - "@example.com".length()) + "@example.com";
		register(VerifiedSignup.session(email), email, PASSWORD).andExpect(status().isCreated());
		login(email, PASSWORD).andExpect(status().isOk());
	}

	@Test
	void 틀린_번호는_5번까지이고_그_뒤에는_맞는_번호도_안_된다() throws Exception {
		String email = newEmail();
		String code = codeFor(email);
		MockHttpSession session = new MockHttpSession();
		for (int i = 0; i < 5; i++) {
			verify(session, email, wrong(code)).andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("CODE_MISMATCH"))
					.andExpect(jsonPath("$.fieldErrors[0].field").value("code"));
		}
		verify(session, email, code).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("CODE_ATTEMPTS_EXCEEDED"));
		register(session, email, PASSWORD).andExpect(status().isBadRequest());
	}

	@Test
	void 만료된_번호_다시_쓴_번호_요청한_적_없는_주소는_거절한다() throws Exception {
		String email = newEmail();
		String code = codeFor(email);
		db.update("UPDATE signup_code SET expires_at = ? WHERE email_hash = ?", LocalDateTime.now().minusSeconds(1),
				Secrets.sha256(email));
		verify(new MockHttpSession(), email, code).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("CODE_EXPIRED"));

		String second = newEmail();
		String used = codeFor(second);
		verify(new MockHttpSession(), second, used).andExpect(status().isNoContent());
		verify(new MockHttpSession(), second, used).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("CODE_INVALID"));

		verify(new MockHttpSession(), newEmail(), "123456").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("CODE_INVALID"));
	}

	@Test
	void 번호는_해시로만_저장하고_유효_시간은_10분이다() throws Exception {
		String email = newEmail();
		String code = codeFor(email);
		var row = db.queryForMap("SELECT code_hash, expires_at FROM signup_code WHERE email_hash = ?",
				Secrets.sha256(email));
		assertThat((String) row.get("code_hash")).doesNotContain(code);
		LocalDateTime expires = db.queryForObject("SELECT expires_at FROM signup_code WHERE email_hash = ?",
				LocalDateTime.class, Secrets.sha256(email));
		assertThat(expires).isBetween(LocalDateTime.now().plusMinutes(9), LocalDateTime.now().plusMinutes(10).plusSeconds(1));
	}

	@Test
	void 다시_보내면_앞_번호는_못_쓴다() throws Exception {
		String email = newEmail();
		String first = codeFor(email);
		ageRequests(2);
		String second = codeFor(email);
		if (!first.equals(second)) {
			verify(new MockHttpSession(), email, first).andExpect(jsonPath("$.code").value("CODE_MISMATCH"));
		}
		verify(new MockHttpSession(), email, second).andExpect(status().isNoContent());
	}

	@Test
	void 같은_주소는_60초에_한_번_1시간에_5번까지() throws Exception {
		String email = newEmail();
		sendCode(email).andExpect(status().isOk());
		sendCode(email.toUpperCase(Locale.ROOT)).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("MAIL_COOLDOWN"));
		for (int i = 0; i < 4; i++) {
			ageRequests(2);
			sendCode(email).andExpect(status().isOk());
		}
		ageRequests(2);
		sendCode(email).andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("MAIL_LIMIT"));
		assertThat(mail.sent).hasSize(5);
		ageRequests(61);
		sendCode(email).andExpect(status().isOk());
	}

	@Test
	void 접속_주소_하나는_1시간에_60번까지이고_다른_주소는_막지_않는다() throws Exception {
		for (int i = 0; i < 60; i++) {
			sendFrom("203.0.113.7", newEmail()).andExpect(status().isOk());
		}
		sendFrom("203.0.113.7", newEmail()).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("MAIL_LIMIT"));
		sendFrom("203.0.113.8", newEmail()).andExpect(status().isOk());
		// 접속 주소는 그대로 저장하지 않는다
		assertThat(db.queryForObject("SELECT COUNT(*) FROM mail_request WHERE client_hash LIKE '%203.0.113%'",
				Integer.class)).isZero();
	}

	private org.springframework.test.web.servlet.ResultActions sendFrom(String address, String email) throws Exception {
		return send(post("/api/auth/email/code").with(request -> {
			request.setRemoteAddr(address);
			return request;
		}), null, "{\"email\":\"" + email + "\"}");
	}

	private org.springframework.test.web.servlet.ResultActions usedEmail(String email) throws Exception {
		return sendCode(email).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("LOGIN_ID_DUPLICATE"))
				.andExpect(jsonPath("$.message").value("이미 사용된 이메일이에요"))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("email"));
	}

	private int codes(String email) {
		return db.queryForObject("SELECT COUNT(*) FROM signup_code WHERE email_hash = ?", Integer.class,
				Secrets.sha256(email));
	}

	@Test
	void 이미_쓰는_주소는_409로_바로_알리고_메일도_번호도_남기지_않는다() throws Exception {
		String taken = newEmail();
		member(taken, PASSWORD, true, "ACTIVE");
		usedEmail(taken.toUpperCase(Locale.ROOT));
		// 다시 눌러도 '1분 뒤' 대기 안내(MAIL_COOLDOWN)가 아니라 같은 안내다
		usedEmail(taken);
		// 옛 방식으로 만든 이메일 모양 아이디(대문자 섞임)도 같은 주소로 본다
		String legacy = "Old." + unique() + "@Example.com";
		member(legacy, PASSWORD, false, "ACTIVE");
		usedEmail(legacy);
		assertThat(mail.sent).isEmpty();
		assertThat(codes(taken)).isZero();
		register(VerifiedSignup.session(legacy.toLowerCase(Locale.ROOT)), legacy, PASSWORD)
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("LOGIN_ID_DUPLICATE"));
	}

	@Test
	void 탈퇴한_회원과_구글로_가입한_회원의_주소도_이미_쓰는_주소다() throws Exception {
		String withdrawn = newEmail();
		member(withdrawn, "", true, "WITHDRAWN");
		usedEmail(withdrawn);
		String google = newEmail();
		long id = member("google_" + unique(), "", false, "ACTIVE");
		db.update("INSERT INTO oauth_account (user_id, provider, provider_user_id, provider_login) VALUES (?, 'GOOGLE', ?, ?)",
				id, unique(), "G." + google);
		usedEmail("g." + google);
		// 깃허브 연결의 provider_login 은 주소가 아니라 계정 이름이라 보지 않는다
		String other = newEmail();
		db.update("INSERT INTO oauth_account (user_id, provider, provider_user_id, provider_login) VALUES (?, 'GITHUB', ?, ?)",
				id, unique(), other);
		sendCode(other).andExpect(status().isOk());
		assertThat(mail.sent).hasSize(1);
		register(VerifiedSignup.session(withdrawn), withdrawn, PASSWORD).andExpect(status().isConflict());
	}

	@Test
	void 이미_쓰는_주소_요청도_접속_주소_제한에_센다() throws Exception {
		String taken = newEmail();
		member(taken, PASSWORD, true, "ACTIVE");
		for (int i = 0; i < 60; i++) {
			sendFrom("203.0.113.9", taken).andExpect(status().isConflict());
		}
		sendFrom("203.0.113.9", taken).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("MAIL_LIMIT"));
		sendFrom("203.0.113.9", newEmail()).andExpect(status().isTooManyRequests());
		assertThat(mail.sent).isEmpty();
	}

	@Test
	void 닉네임_확인은_접속_주소_제한이_있고_메일_한도는_깎지_않는다() throws Exception {
		for (int i = 0; i < 60; i++) {
			checkNicknameFrom("203.0.113.10").andExpect(status().isOk()).andExpect(jsonPath("$.available").value(true));
		}
		checkNicknameFrom("203.0.113.10").andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("MAIL_LIMIT"));
		sendFrom("203.0.113.10", newEmail()).andExpect(status().isOk());
	}

	private org.springframework.test.web.servlet.ResultActions checkNicknameFrom(String address) throws Exception {
		return send(post("/api/auth/nickname/check").with(request -> {
			request.setRemoteAddr(address);
			return request;
		}), null, "{\"nickname\":\"" + unique() + "\"}");
	}

	@Test
	void 메일을_보내지_못하면_503이고_로그에_주소를_남기지_않는다(CapturedOutput output) throws Exception {
		String email = newEmail();
		mail.failing = true;
		sendCode(email).andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.code").value("MAIL_SEND_FAILED"));
		assertThat(db.queryForObject("SELECT COUNT(*) FROM signup_code WHERE email_hash = ?", Integer.class,
				Secrets.sha256(email))).isZero();
		assertThat(output).contains("인증 메일을 보내지 못했습니다").doesNotContain(email);
	}

	@Test
	void 메일_설정이_없으면_준비_중이고_기존_아이디_로그인은_된다() throws Exception {
		mail.ready = false;
		sendCode(newEmail()).andExpect(status().isServiceUnavailable())
				.andExpect(jsonPath("$.code").value("MAIL_NOT_CONFIGURED"));
		String plain = unique();
		member(plain, PASSWORD, false, "ACTIVE");
		login(plain, PASSWORD).andExpect(status().isOk()).andExpect(jsonPath("$.loginId").value(plain));
		assertThat(mail.sent).isEmpty();
	}

	@Test
	void 같은_번호를_동시에_보내도_한_번만_성공한다() throws Exception {
		String email = newEmail();
		String code = codeFor(email);
		var attempts = new java.util.ArrayList<CompletableFuture<Integer>>();
		for (int i = 0; i < 4; i++) {
			attempts.add(CompletableFuture.supplyAsync(() -> {
				try {
					return verify(new MockHttpSession(), email, code).andReturn().getResponse().getStatus();
				} catch (Exception e) {
					throw new IllegalStateException(e);
				}
			}));
		}
		assertThat(attempts.stream().map(CompletableFuture::join).filter(s -> s == 204)).hasSize(1);
	}
}
