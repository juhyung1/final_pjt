package com.ssafy.jobslab.global.client.github;

import java.io.IOException;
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
 * GitHub OAuth 호출 (JL16b, 결정 4번 A안). 연결 한 번에 서버끼리 두 번만 부른다.
 * <ol>
 * <li>{@code POST {oauth}/login/oauth/access_token}: 승인 코드를 토큰으로 바꾼다(클라이언트 비밀은 여기서만 쓴다).</li>
 * <li>{@code GET {api}/user}: 그 토큰으로 계정 숫자 id·로그인 이름을 읽는다.</li>
 * </ol>
 * 토큰은 {@link #fetchAccount} 안의 지역 변수로만 쓰고 바로 버린다. 반환값·예외·로그 어디에도 넣지 않는다.
 * 실패는 {@link GithubOAuthException} 으로 감싸고 메시지에는 단계와 실패 종류(HTTP 상태·예외 이름)만 넣는다.
 * <p>
 * 왜 java.net.http.HttpClient 인가: 기존 외부 호출(커리어넷·AI)이 쓰는 HttpURLConnection 은 로그 수준을 DEBUG 로 올리면 JDK 가
 * 요청 머리글(Authorization: Bearer 토큰)을 그대로 로그에 찍는다(테스트가 잡았다). 이 클라이언트는 머리글을 로그에 남기지 않고 다른 주소로의
 * 자동 이동도 따라가지 않는다. 제한 시간은 두 겹이다: 요청마다 응답 머리글까지 readTimeoutMs, 그리고 본문을 다 읽을 때까지를 포함한
 * 호출 전체 연결+읽기 제한(느리게 흘려보내는 응답도 끊는다).
 */
public class GithubOAuthClient {

	static final int MAX_LOGIN_LENGTH = 100;
	private static final JsonMapper JSON = JsonMapper.builder().build();
	private static final String USER_AGENT = "github-account-connect";

	private final GithubOAuthProperties properties;
	private final HttpClient http;

	public GithubOAuthClient(GithubOAuthProperties properties, HttpClient http) {
		this.properties = properties;
		this.http = http;
	}

	/**
	 * GitHub 승인 화면 주소. redirect_uri 는 설정값이고 scope 는 보내지 않는다(권한 범위 없음 = 공개 정보만).
	 * 값은 모두 퍼센트 인코딩한다.
	 */
	public String authorizeUrl(String state) {
		return base(properties.oauthBaseUrl()) + "/login/oauth/authorize?client_id=" + enc(properties.clientId())
				+ "&redirect_uri=" + enc(properties.redirectUri()) + "&state=" + enc(state);
	}

	/**
	 * 승인 코드로 토큰을 받고 그 토큰으로 계정 id·이름을 읽어 돌려준다. 토큰은 이 메서드 밖으로 나가지 않는다.
	 *
	 * @throws GithubOAuthException 교환 실패(코드가 틀렸거나 쓰였음, 제한 시간, 5xx, 읽을 수 없는 응답, 계정 정보가 비정상)
	 */
	public GithubAccount fetchAccount(String code) {
		String token = exchange(code);
		return readUser(token);
	}

	private String exchange(String code) {
		Map<String, String> form = new LinkedHashMap<>();
		form.put("client_id", properties.clientId());
		form.put("client_secret", properties.clientSecret());
		form.put("code", code);
		form.put("redirect_uri", properties.redirectUri());
		String body = form.entrySet().stream().map(e -> enc(e.getKey()) + "=" + enc(e.getValue())).collect(Collectors.joining("&"));
		HttpRequest request = request(base(properties.oauthBaseUrl()) + "/login/oauth/access_token")
				.header("Content-Type", "application/x-www-form-urlencoded")
				.header("Accept", "application/json")
				.POST(HttpRequest.BodyPublishers.ofString(body))
				.build();
		JsonNode json = parse("토큰 교환", call("토큰 교환", request));
		// 코드가 틀리면 GitHub 는 200 과 {"error":"bad_verification_code"} 를 준다. 토큰이 없으면 실패다.
		JsonNode token = json.path("access_token");
		if (!token.isString() || token.stringValue().isBlank()) {
			throw new GithubOAuthException("GitHub 토큰 교환 실패: 응답에 토큰이 없음");
		}
		return token.stringValue();
	}

	private GithubAccount readUser(String token) {
		HttpRequest request = request(base(properties.apiBaseUrl()) + "/user")
				.header("Authorization", "Bearer " + token)
				.header("Accept", "application/vnd.github+json")
				.header("X-GitHub-Api-Version", "2022-11-28")
				.GET()
				.build();
		JsonNode json = parse("계정 조회", call("계정 조회", request));
		JsonNode id = json.path("id");
		JsonNode login = json.path("login");
		if (!id.isIntegralNumber() || !id.canConvertToLong() || id.longValue() <= 0 || !login.isString() || login.stringValue().isBlank()
				|| login.stringValue().length() > MAX_LOGIN_LENGTH) {
			throw new GithubOAuthException("GitHub 계정 조회 실패: 계정 정보가 올바르지 않음");
		}
		return new GithubAccount(String.valueOf(id.longValue()), login.stringValue());
	}

	private HttpRequest.Builder request(String url) {
		return HttpRequest.newBuilder(URI.create(url)).header("User-Agent", USER_AGENT).timeout(Duration.ofMillis(properties.readTimeoutMs()));
	}

	/** 요청 하나를 보내고 2xx 본문을 돌려준다. 전체 제한 시간을 넘기면 요청을 취소한다. */
	private String call(String step, HttpRequest request) {
		long totalMillis = (long) properties.connectTimeoutMs() + properties.readTimeoutMs();
		CompletableFuture<HttpResponse<String>> future = http.sendAsync(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
		try {
			HttpResponse<String> response = future.get(totalMillis, TimeUnit.MILLISECONDS);
			if (response.statusCode() / 100 != 2) {
				throw new GithubOAuthException("GitHub " + step + " 실패: HTTP " + response.statusCode());
			}
			return response.body();
		} catch (TimeoutException e) {
			future.cancel(true);
			throw new GithubOAuthException("GitHub " + step + " 실패: 제한 시간 초과");
		} catch (InterruptedException e) {
			future.cancel(true);
			Thread.currentThread().interrupt();
			throw new GithubOAuthException("GitHub " + step + " 실패: 중단됨");
		} catch (ExecutionException e) {
			Throwable cause = e.getCause();
			// 예외 이름만 남긴다. 메시지에는 요청 주소 등이 들어 있을 수 있어 쓰지 않는다.
			throw new GithubOAuthException("GitHub " + step + " 실패: " + (cause == null ? e.getClass().getSimpleName() : cause.getClass().getSimpleName()));
		}
	}

	private static JsonNode parse(String step, String body) {
		try {
			JsonNode json = JSON.readTree(body);
			if (json == null || !json.isObject()) {
				throw new GithubOAuthException("GitHub " + step + " 실패: 응답이 JSON 객체가 아님");
			}
			return json;
		} catch (JacksonException e) {
			throw new GithubOAuthException("GitHub " + step + " 실패: 응답을 읽을 수 없음");
		}
	}

	private static String base(String url) {
		return url.replaceAll("/+$", "");
	}

	private static String enc(String value) {
		return URLEncoder.encode(value, StandardCharsets.UTF_8);
	}

}
