package com.ssafy.jobslab.domain.auth.email;

import org.springframework.mock.web.MockHttpSession;

/** 가입 자체를 보지 않는 테스트용: 이메일 인증을 마친 세션을 만든다. 인증 흐름은 EmailSignupApiTest 가 본다. */
public final class VerifiedSignup {

	private VerifiedSignup() { }

	public static MockHttpSession session(String email) {
		MockHttpSession session = new MockHttpSession();
		SignupVerificationService.markVerified(session, email);
		return session;
	}
}
