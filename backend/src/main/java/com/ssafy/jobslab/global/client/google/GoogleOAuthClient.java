package com.ssafy.jobslab.global.client.google;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.stream.Collectors;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * 구글 OAuth 2.0 호출(구글 로그인, 12/21). 로그인 한 번에 서버끼리 두 번만 부른다.
 * <ol>
 * <li>{@code POST {tokenUrl}}: 승인 코드와 PKCE 검증값으로 토큰을 받는다(클라이언트 비밀은 여기서만 쓴다).</li>
 * <li>{@code GET {userinfoUrl}}: 그 토큰으로 계정 번호(sub)·이메일·이름을 읽는다.</li>
 * </ol>
 * id_token 서명 검증 대신 userinfo 를 부른다: 토큰을 구글에서 직접(서버끼리, HTTPS) 받았으므로 출처가 확실하고, 서명 키를 받아 두는 일이 없다.
 * 토큰은 {@link #fetchAccount} 안의 지역 변수로만 쓰고 버린다. 실패는 {@link GoogleOAuthException} 으로 단계와 종류만 알린다.
 * HTTP 클라이언트를 고른 이유와 두 겹의 제한 시간은 GithubOAuthClient 와 같다.
 */
public class GoogleOAuthClient {

	static final int MAX_SUB_LENGTH = 64; // oauth_account.provider_user_id 칸 길이
	static final int MAX_NAME_LENGTH = 50; // 가입 화면 이름 칸 길이(넘으면 잘라서 미리 채운다)
	private static final JsonMapper JSON = JsonMapper.builder().build();

	private final GoogleOAuthProperties properties;
	private final HttpClient http;

	public GoogleOAuthClient(GoogleOAuthProperties properties, HttpClient http) {
		this.properties = properties;
		this.http = http;
	}

	/**
	 * 구글 승인 화면 주소. 범위는 openid·email·profile, PKCE(S256)와 state 를 붙인다. 매번 계정을 고르게 한다(prompt=select_account):
	 * 탈퇴 재인증에서 다른 계정으로 바꿔 고를 수 있어야 하고, 공용 PC 에서 이전 사람의 계정으로 바로 들어가지 않게 한다.
	 */
	public String authorizeUrl(String state, String codeChallenge) {
		return properties.authUrl() + "?client_id=" + enc(properties.clientId())
				+ "&redirect_uri=" + enc(properties.redirectUri())
				+ "&response_type=code&scope=" + enc("openid email profile")
				+ "&state=" + enc(state)
				+ "&code_challenge=" + enc(codeChallenge) + "&code_challenge_method=S256"
				+ "&prompt=select_account";
	}

	/**
	 * 승인 코드를 토큰으로 바꾸고 계정 정보를 읽는다. 토큰은 이 메서드 밖으로 나가지 않는다.
	 *
	 * @throws GoogleOAuthException 교환 실패(코드가 틀렸거나 쓰였음, 제한 시간, 5xx, 읽을 수 없는 응답, 계정 번호 이상)
	 */
	public GoogleAccount fetchAccount(String code, String codeVerifier) {
		return readUser(exchange(code, codeVerifier));
	}

	private String exchange(String code, String codeVerifier) {
		Map<String, String> form = new LinkedHashMap<>();
		form.put("code", code);
		form.put("client_id", properties.clientId());
		form.put("client_secret", properties.clientSecret());
		form.put("redirect_uri", properties.redirectUri());
		form.put("grant_type", "authorization_code");
		form.put("code_verifier", codeVerifier);
		String body = form.entrySet().stream().map(e -> enc(e.getKey()) + "=" + enc(e.getValue())).collect(Collectors.joining("&"));
		HttpRequest request = request(properties.tokenUrl())
				.header("Content-Type", "application/x-www-form-urlencoded")
				.header("Accept", "application/json")
				.POST(HttpRequest.BodyPublishers.ofString(body))
				.build();
		JsonNode token = parse("토큰 교환", call("토큰 교환", request)).path("access_token");
		if (!token.isString() || token.stringValue().isBlank()) {
			throw new GoogleOAuthException("구글 토큰 교환 실패: 응답에 토큰이 없음");
		}
		return token.stringValue();
	}

	private GoogleAccount readUser(String token) {
		HttpRequest request = request(properties.userinfoUrl())
				.header("Authorization", "Bearer " + token)
				.header("Accept", "application/json")
				.GET()
				.build();
		JsonNode json = parse("계정 조회", call("계정 조회", request));
		JsonNode sub = json.path("sub");
		if (!sub.isString() || sub.stringValue().isBlank() || sub.stringValue().length() > MAX_SUB_LENGTH) {
			throw new GoogleOAuthException("구글 계정 조회 실패: 계정 번호가 올바르지 않음");
		}
		// 확인되지 않은 이메일은 쓰지 않는다(가입 화면 안내용일 뿐이지만 남의 주소일 수 있다).
		String email = json.path("email_verified").asBoolean(false) && json.path("email").isString() ? json.path("email").stringValue() : "";
		String name = json.path("name").isString() ? json.path("name").stringValue().strip() : "";
		if (name.length() > MAX_NAME_LENGTH) {
			name = name.substring(0, MAX_NAME_LENGTH);
		}
		return new GoogleAccount(sub.stringValue(), email, name);
	}

	private HttpRequest.Builder request(String url) {
		return HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofMillis(properties.readTimeoutMs()));
	}

	/** 요청 하나를 보내고 2xx 본문을 돌려준다. 전체 제한 시간을 넘기면 요청을 취소한다. */
	private String call(String step, HttpRequest request) {
		long totalMillis = (long) properties.connectTimeoutMs() + properties.readTimeoutMs();
		CompletableFuture<HttpResponse<String>> future = http.sendAsync(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
		try {
			HttpResponse<String> response = future.get(totalMillis, TimeUnit.MILLISECONDS);
			if (response.statusCode() / 100 != 2) {
				throw new GoogleOAuthException("구글 " + step + " 실패: HTTP " + response.statusCode());
			}
			return response.body();
		} catch (TimeoutException e) {
			future.cancel(true);
			throw new GoogleOAuthException("구글 " + step + " 실패: 제한 시간 초과");
		} catch (InterruptedException e) {
			future.cancel(true);
			Thread.currentThread().interrupt();
			throw new GoogleOAuthException("구글 " + step + " 실패: 중단됨");
		} catch (ExecutionException e) {
			Throwable cause = e.getCause();
			throw new GoogleOAuthException("구글 " + step + " 실패: " + (cause == null ? e.getClass().getSimpleName() : cause.getClass().getSimpleName()));
		}
	}

	private static JsonNode parse(String step, String body) {
		try {
			JsonNode json = JSON.readTree(body);
			if (json == null || !json.isObject()) {
				throw new GoogleOAuthException("구글 " + step + " 실패: 응답이 JSON 객체가 아님");
			}
			return json;
		} catch (JacksonException e) {
			throw new GoogleOAuthException("구글 " + step + " 실패: 응답을 읽을 수 없음");
		}
	}

	private static String enc(String value) {
		return URLEncoder.encode(value, StandardCharsets.UTF_8);
	}

}
