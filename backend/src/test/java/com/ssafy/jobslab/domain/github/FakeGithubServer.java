package com.ssafy.jobslab.domain.github;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;

import org.springframework.test.context.DynamicPropertyRegistry;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * JL16b 테스트용 가짜 GitHub. 로컬 포트에서 JDK 내장 HttpServer 로 두 주소만 흉내 낸다(외부 의존성·실제 GitHub 호출 없음).
 * <ul>
 * <li>{@code POST /login/oauth/access_token}: 폼의 code 가 {@link #validCode} 와 같을 때만 토큰을 준다. 틀리면 실제 GitHub 처럼 200 과 {"error":"bad_verification_code"}.</li>
 * <li>{@code GET /user}: {@code Authorization: Bearer {token}} 이 맞을 때만 {id, login} 을 준다.</li>
 * </ul>
 * 시나리오는 {@link #tokenMode}·{@link #userMode} 로 바꾼다. 받은 요청은 {@link #requests()} 로 본다.
 * 아래 값은 모두 시험용 가짜다. 토큰은 로그·DB 어디에도 없어야 하므로 눈에 띄는 글자를 넣었다.
 */
final class FakeGithubServer implements AutoCloseable {

	/**
	 * OK 정상 · HTTP_500/HTTP_401 오류 응답 · SLOW 머리글 전에 지연 · SLOW_BODY 머리글은 바로 주고 본문을 중간에 멈춤 ·
	 * REDIRECT 다른 주소로 이동시킴 · GARBAGE JSON 이 아님 · EMPTY_JSON 빈 객체 · DROP 아무 답 없이 연결을 끊음
	 */
	enum Mode { OK, HTTP_500, HTTP_401, SLOW, SLOW_BODY, REDIRECT, GARBAGE, EMPTY_JSON, DROP }

	/** 받은 요청 한 건. 헤더 이름은 소문자. */
	record Received(String method, String path, Map<String, String> headers, Map<String, String> form) {
	}

	static final String TOKEN = "gho_FAKE_TOKEN_must_never_leak_0123456789";
	static final String CODE = "fake-code-must-never-leak-abcdef";
	/** 가짜 서버가 느리게 답하는 시간. 테스트 클라이언트의 읽기 제한(400ms)보다 충분히 길다. */
	static final long SLOW_MILLIS = 1500;
	/** 본문을 중간에 멈추는 시간. 호출 전체 제한(연결 1000 + 읽기 400 = 1400ms)보다 충분히 길다. */
	static final long SLOW_BODY_MILLIS = 4000;

	/** 테스트 JVM 하나에 서버 하나. 포트가 스프링 설정에 들어가므로 컨텍스트가 캐시돼도 같은 서버를 본다. */
	private static final FakeGithubServer SHARED = new FakeGithubServer();

	static FakeGithubServer shared() {
		return SHARED;
	}

	/**
	 * 연결 설정을 시험용 값으로 채운다: 가짜 키 셋, 가짜 서버 주소, 짧은 제한 시간(400ms).
	 * 개발자 PC 의 .env 에 진짜 키가 있어도 테스트 설정이 앞서므로 실제 GitHub 로 가지 않는다.
	 */
	static void register(DynamicPropertyRegistry registry) {
		registry.add("app.github.client-id", () -> "test-client-id");
		registry.add("app.github.client-secret", () -> "test-client-secret-must-never-leak");
		registry.add("app.github.redirect-uri", () -> REDIRECT_URI);
		registry.add("app.github.oauth-base-url", SHARED::baseUrl);
		registry.add("app.github.api-base-url", SHARED::baseUrl);
		registry.add("app.github.connect-timeout-ms", () -> "1000");
		registry.add("app.github.read-timeout-ms", () -> "400");
	}

	static final String REDIRECT_URI = "http://localhost:5173/api/github/callback";
	static final String CLIENT_ID = "test-client-id";
	static final String CLIENT_SECRET = "test-client-secret-must-never-leak";

	volatile Mode tokenMode = Mode.OK;
	volatile Mode userMode = Mode.OK;
	volatile String validCode = CODE;
	volatile long userId = 4242;
	volatile String login = "octo-fake";
	/** /user 응답의 본문을 통째로 바꿀 때(예: id 없음). null 이면 userId·login 으로 만든다. */
	volatile String userBodyOverride = null;

	private final HttpServer server;
	private final List<Received> requests = Collections.synchronizedList(new ArrayList<>());

	private FakeGithubServer() {
		try {
			server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
		// 데몬 스레드: 느린 응답을 흉내 내는 핸들러가 테스트 JVM 종료를 붙잡지 않게 한다.
		server.setExecutor(Executors.newCachedThreadPool(runnable -> {
			Thread thread = new Thread(runnable, "fake-github");
			thread.setDaemon(true);
			return thread;
		}));
		server.createContext("/login/oauth/access_token", this::token);
		server.createContext("/user", this::user);
		server.createContext("/elsewhere", exchange -> { record(exchange, Map.of()); send(exchange, 200, "{}"); });
		server.start();
	}

	String baseUrl() {
		return "http://127.0.0.1:" + server.getAddress().getPort();
	}

	List<Received> requests() {
		synchronized (requests) {
			return new ArrayList<>(requests);
		}
	}

	int requestCount() {
		return requests.size();
	}

	void reset() {
		tokenMode = Mode.OK;
		userMode = Mode.OK;
		validCode = CODE;
		userId = 4242;
		login = "octo-fake";
		userBodyOverride = null;
		requests.clear();
	}

	private void token(HttpExchange exchange) throws IOException {
		Map<String, String> form = parseForm(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
		record(exchange, form);
		if (!"POST".equals(exchange.getRequestMethod())) {
			send(exchange, 405, "{}");
			return;
		}
		switch (tokenMode) {
			case HTTP_500 -> send(exchange, 500, "{\"message\":\"boom\"}");
			case HTTP_401 -> send(exchange, 401, "{\"message\":\"nope\"}");
			case SLOW -> {
				sleep(SLOW_MILLIS);
				send(exchange, 200, "{\"access_token\":\"" + TOKEN + "\",\"token_type\":\"bearer\",\"scope\":\"\"}");
			}
			case SLOW_BODY -> slowBody(exchange, "{\"access_token\":\"" + TOKEN + "\",\"token_type\":\"bearer\",\"scope\":\"\"}");
			case REDIRECT -> redirect(exchange);
			case GARBAGE -> send(exchange, 200, "<html>not json</html>");
			case EMPTY_JSON -> send(exchange, 200, "{}");
			case DROP -> exchange.close();
			case OK -> {
				if (validCode.equals(form.get("code"))) {
					send(exchange, 200, "{\"access_token\":\"" + TOKEN + "\",\"token_type\":\"bearer\",\"scope\":\"\"}");
				} else {
					send(exchange, 200, "{\"error\":\"bad_verification_code\",\"error_description\":\"The code passed is incorrect or expired.\"}");
				}
			}
		}
	}

	private void user(HttpExchange exchange) throws IOException {
		record(exchange, Map.of());
		switch (userMode) {
			case HTTP_500 -> send(exchange, 500, "{\"message\":\"boom\"}");
			case HTTP_401 -> send(exchange, 401, "{\"message\":\"Bad credentials\"}");
			case SLOW -> {
				sleep(SLOW_MILLIS);
				send(exchange, 200, userBody());
			}
			case SLOW_BODY -> slowBody(exchange, userBody());
			case REDIRECT -> redirect(exchange);
			case GARBAGE -> send(exchange, 200, "<html>not json</html>");
			case EMPTY_JSON -> send(exchange, 200, "{}");
			case DROP -> exchange.close();
			case OK -> {
				if (("Bearer " + TOKEN).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
					send(exchange, 200, userBody());
				} else {
					send(exchange, 401, "{\"message\":\"Bad credentials\"}");
				}
			}
		}
	}

	private String userBody() {
		if (userBodyOverride != null) {
			return userBodyOverride;
		}
		// 실제 응답에는 이 밖에도 많은 칸이 온다. 서버가 모르는 칸을 무시하는지도 함께 본다.
		return "{\"login\":\"" + login + "\",\"id\":" + userId + ",\"node_id\":\"X\",\"type\":\"User\",\"public_repos\":3}";
	}

	private void record(HttpExchange exchange, Map<String, String> form) {
		Map<String, String> headers = new LinkedHashMap<>();
		exchange.getRequestHeaders().forEach((name, values) -> headers.put(name.toLowerCase(), String.join(",", values)));
		requests.add(new Received(exchange.getRequestMethod(), exchange.getRequestURI().getPath(), headers, form));
	}

	private static Map<String, String> parseForm(String body) {
		Map<String, String> form = new LinkedHashMap<>();
		if (body.isBlank()) {
			return form;
		}
		for (String pair : body.split("&")) {
			int eq = pair.indexOf('=');
			String key = URLDecoder.decode(eq < 0 ? pair : pair.substring(0, eq), StandardCharsets.UTF_8);
			String value = eq < 0 ? "" : URLDecoder.decode(pair.substring(eq + 1), StandardCharsets.UTF_8);
			form.put(key, value);
		}
		return form;
	}

	private static void send(HttpExchange exchange, int status, String body) throws IOException {
		byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
		exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
		try {
			exchange.sendResponseHeaders(status, bytes.length);
			try (OutputStream out = exchange.getResponseBody()) {
				out.write(bytes);
			}
		} catch (IOException e) {
			// 클라이언트가 제한 시간으로 먼저 끊은 경우(느린 응답 시나리오). 서버 쪽에서는 무시한다.
		} finally {
			exchange.close();
		}
	}

	/** 머리글과 본문 앞부분만 보내고 멈췄다가 나머지를 보낸다. 느리게 흘려보내는 응답을 흉내 낸다. */
	private static void slowBody(HttpExchange exchange, String body) throws IOException {
		byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
		exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
		try {
			exchange.sendResponseHeaders(200, bytes.length);
			OutputStream out = exchange.getResponseBody();
			out.write(bytes, 0, 5);
			out.flush();
			sleep(SLOW_BODY_MILLIS);
			out.write(bytes, 5, bytes.length - 5);
			out.close();
		} catch (IOException e) {
			// 클라이언트가 제한 시간으로 먼저 끊었다.
		} finally {
			exchange.close();
		}
	}

	private static void redirect(HttpExchange exchange) throws IOException {
		exchange.getResponseHeaders().set("Location", "/elsewhere");
		send(exchange, 302, "{}");
	}

	private static void sleep(long millis) {
		try {
			Thread.sleep(millis);
		} catch (InterruptedException e) {
			Thread.currentThread().interrupt();
		}
	}

	@Override
	public void close() {
		server.stop(0);
	}

}
