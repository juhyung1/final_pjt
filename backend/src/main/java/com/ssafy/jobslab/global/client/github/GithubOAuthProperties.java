package com.ssafy.jobslab.global.client.github;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 {@code app.github.*} (JL16b GitHub 계정 연결).
 *
 * @param clientId OAuth 앱의 클라이언트 ID. 값은 .env 의 GITHUB_CLIENT_ID 에서 온다
 * @param clientSecret OAuth 앱의 클라이언트 비밀. 값은 .env 의 GITHUB_CLIENT_SECRET 에서 온다. 서버 밖으로 나가지 않는다
 * @param redirectUri GitHub 가 승인 뒤 돌아올 주소. 값은 .env 의 GITHUB_REDIRECT_URI 에서 오고 요청에서 받지 않는다
 * @param oauthBaseUrl 승인·토큰 교환 주소의 기준(기본 https://github.com). 테스트는 가짜 서버 주소로 바꾼다
 * @param apiBaseUrl 계정 조회 API 의 기준(기본 https://api.github.com)
 * @param connectTimeoutMs 연결 제한 시간(기본 3000)
 * @param readTimeoutMs 응답 읽기 제한 시간(기본 3000)
 */
@ConfigurationProperties("app.github")
public record GithubOAuthProperties(String clientId, String clientSecret, String redirectUri, String oauthBaseUrl,
		String apiBaseUrl, Integer connectTimeoutMs, Integer readTimeoutMs) {

	public GithubOAuthProperties {
		clientId = clientId == null ? "" : clientId.strip();
		clientSecret = clientSecret == null ? "" : clientSecret.strip();
		redirectUri = redirectUri == null ? "" : redirectUri.strip();
		oauthBaseUrl = oauthBaseUrl == null || oauthBaseUrl.isBlank() ? "https://github.com" : oauthBaseUrl.strip();
		apiBaseUrl = apiBaseUrl == null || apiBaseUrl.isBlank() ? "https://api.github.com" : apiBaseUrl.strip();
		connectTimeoutMs = connectTimeoutMs == null ? 3000 : connectTimeoutMs;
		readTimeoutMs = readTimeoutMs == null ? 3000 : readTimeoutMs;
	}

	/** 세 값이 모두 채워져 있어야 연결을 시작할 수 있다. 하나라도 비면 서버는 그대로 뜨고 연결만 막힌다. */
	public boolean isConfigured() {
		return !clientId.isEmpty() && !clientSecret.isEmpty() && !redirectUri.isEmpty();
	}

	/** 클라이언트 비밀이 로그·오류 화면에 찍히지 않게 값을 빼고 보여 준다. */
	@Override
	public String toString() {
		return "GithubOAuthProperties[configured=" + isConfigured() + ", oauthBaseUrl=" + oauthBaseUrl + ", apiBaseUrl=" + apiBaseUrl + "]";
	}

}
