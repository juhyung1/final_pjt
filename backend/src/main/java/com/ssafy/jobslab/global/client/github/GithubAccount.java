package com.ssafy.jobslab.global.client.github;

/** GitHub 가 알려 준 계정의 공개 정보. 숫자 id(문자열)와 로그인 이름뿐이고 토큰은 담지 않는다. */
public record GithubAccount(String providerUserId, String login) {
}
