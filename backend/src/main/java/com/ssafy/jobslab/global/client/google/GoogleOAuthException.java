package com.ssafy.jobslab.global.client.google;

/** 구글 호출 실패. 메시지에는 단계와 실패 종류만 넣는다(코드·토큰·비밀·응답 본문은 넣지 않는다). */
public class GoogleOAuthException extends RuntimeException {

	public GoogleOAuthException(String message) {
		super(message);
	}

}
