package com.ssafy.jobslab.global.client.github;

/**
 * GitHub 호출 실패. 메시지에는 어느 단계에서 어떤 종류로 실패했는지만 넣는다.
 * 인증 코드·토큰·클라이언트 비밀·응답 본문은 넣지 않고, 원인 예외도 잇지 않는다(그대로 로그에 찍히면 값이 남을 수 있다).
 */
public class GithubOAuthException extends RuntimeException {

	public GithubOAuthException(String message) {
		super(message);
	}

}
