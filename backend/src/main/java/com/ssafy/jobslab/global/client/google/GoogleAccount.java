package com.ssafy.jobslab.global.client.google;

/**
 * 구글 계정 조회 결과. sub 는 구글이 바꾸지 않는 계정 번호(로그인 연결의 기준), email·name 은 가입 화면에 미리 채우는 값이다.
 *
 * @param sub 구글 계정 고유 번호(64자 이하만 받는다)
 * @param email 확인된 이메일(없거나 확인 안 됐으면 빈 문자열)
 * @param name 구글 프로필 이름(없으면 빈 문자열)
 */
public record GoogleAccount(String sub, String email, String name) {

	/** 이메일·이름이 로그에 찍히지 않게 값을 빼고 보여 준다. */
	@Override
	public String toString() {
		return "GoogleAccount[]";
	}

}
