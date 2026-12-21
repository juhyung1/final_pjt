package com.ssafy.jobslab.global.client.google;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml 의 {@code app.google.*} (구글 로그인, 12/21).
 *
 * @param clientId Google Cloud OAuth 클라이언트 ID. 값은 .env 의 GOOGLE_CLIENT_ID 에서 온다
 * @param clientSecret OAuth 클라이언트 비밀. 값은 .env 의 GOOGLE_CLIENT_SECRET 에서 온다. 서버 밖으로 나가지 않는다
 * @param redirectUri 구글이 승인 뒤 돌아올 주소(…/api/auth/google/callback). .env 의 GOOGLE_REDIRECT_URI, 요청에서 받지 않는다
 * @param authUrl 승인 화면 주소(기본 https://accounts.google.com/o/oauth2/v2/auth). 테스트는 가짜 서버로 바꾼다
 * @param tokenUrl 코드 교환 주소(기본 https://oauth2.googleapis.com/token)
 * @param userinfoUrl 계정 조회 주소(기본 https://openidconnect.googleapis.com/v1/userinfo)
 * @param connectTimeoutMs 연결 제한 시간(기본 3000)
 * @param readTimeoutMs 응답 읽기 제한 시간(기본 3000)
 */
@ConfigurationProperties("app.google")
public record GoogleOAuthProperties(String clientId, String clientSecret, String redirectUri, String authUrl,
		String tokenUrl, String userinfoUrl, Integer connectTimeoutMs, Integer readTimeoutMs) {

	public GoogleOAuthProperties {
		clientId = clientId == null ? "" : clientId.strip();
		clientSecret = clientSecret == null ? "" : clientSecret.strip();
		redirectUri = redirectUri == null ? "" : redirectUri.strip();
		authUrl = blankTo(authUrl, "https://accounts.google.com/o/oauth2/v2/auth");
		tokenUrl = blankTo(tokenUrl, "https://oauth2.googleapis.com/token");
		userinfoUrl = blankTo(userinfoUrl, "https://openidconnect.googleapis.com/v1/userinfo");
		connectTimeoutMs = connectTimeoutMs == null ? 3000 : connectTimeoutMs;
		readTimeoutMs = readTimeoutMs == null ? 3000 : readTimeoutMs;
	}

	private static String blankTo(String value, String fallback) {
		return value == null || value.isBlank() ? fallback : value.strip();
	}

	/** 세 값이 모두 있어야 구글 로그인을 시작한다. 하나라도 비면 서버는 그대로 뜨고 버튼만 안내로 바뀐다. */
	public boolean isConfigured() {
		return !clientId.isEmpty() && !clientSecret.isEmpty() && !redirectUri.isEmpty();
	}

	/** 클라이언트 비밀이 로그·오류 화면에 찍히지 않게 값을 빼고 보여 준다. */
	@Override
	public String toString() {
		return "GoogleOAuthProperties[configured=" + isConfigured() + ", authUrl=" + authUrl + "]";
	}

}
