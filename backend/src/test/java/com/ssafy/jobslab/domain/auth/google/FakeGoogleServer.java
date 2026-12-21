package com.ssafy.jobslab.domain.auth.google;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import org.springframework.test.context.DynamicPropertyRegistry;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * 구글 로그인 테스트용 가짜 구글(JDK 내장 HttpServer, 외부 호출 없음).
 * <ul>
 * <li>{@code POST /token}: code 가 {@link #CODE} 이고 code_verifier 의 SHA-256 이 시작 때 보낸 code_challenge({@link #expectedChallenge})와
 * 같을 때만 토큰을 준다(PKCE 를 실제로 확인한다). 아니면 400 invalid_grant.</li>
 * <li>{@code GET /userinfo}: Bearer 토큰이 맞을 때만 {@link #sub}·이메일·이름을 준다.</li>
 * </ul>
 * 값은 모두 시험용 가짜다.
 */
final class FakeGoogleServer {

	static final String CODE = "fake-google-code";
	static final String TOKEN = "ya29.FAKE_GOOGLE_TOKEN_must_never_leak";
	static final String REDIRECT_URI = "http://localhost:5173/api/auth/google/callback";

	private static final FakeGoogleServer SHARED = new FakeGoogleServer();

	static FakeGoogleServer shared() {
		return SHARED;
	}

	/** 구글 로그인 설정을 시험용 값으로 채운다(가짜 키·가짜 서버 주소·짧은 제한 시간). */
	static void register(DynamicPropertyRegistry registry) {
		registry.add("app.google.client-id", () -> "test-google-client");
		registry.add("app.google.client-secret", () -> "test-google-secret-must-never-leak");
		registry.add("app.google.redirect-uri", () -> REDIRECT_URI);
		registry.add("app.google.auth-url", () -> SHARED.baseUrl() + "/auth");
		registry.add("app.google.token-url", () -> SHARED.baseUrl() + "/token");
		registry.add("app.google.userinfo-url", () -> SHARED.baseUrl() + "/userinfo");
		registry.add("app.google.connect-timeout-ms", () -> "1000");
		registry.add("app.google.read-timeout-ms", () -> "1000");
	}

	volatile String sub = "109876543210987654321";
	volatile String email = "fake-user@example.com";
	volatile String name = "가짜 구글 사용자";
	volatile String expectedChallenge = "";
	final AtomicInteger tokenCalls = new AtomicInteger();

	private final HttpServer server;

	private FakeGoogleServer() {
		try {
			server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
		} catch (IOException e) {
			throw new IllegalStateException(e);
		}
		server.setExecutor(Executors.newCachedThreadPool(runnable -> {
			Thread thread = new Thread(runnable, "fake-google");
			thread.setDaemon(true);
			return thread;
		}));
		server.createContext("/token", this::token);
		server.createContext("/userinfo", this::userinfo);
		server.start();
	}

	String baseUrl() {
		return "http://127.0.0.1:" + server.getAddress().getPort();
	}

	void reset() {
		sub = "109876543210987654321";
		email = "fake-user@example.com";
		name = "가짜 구글 사용자";
		expectedChallenge = "";
		tokenCalls.set(0);
	}

	private void token(HttpExchange exchange) throws IOException {
		tokenCalls.incrementAndGet();
		Map<String, String> form = parseForm(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
		String verifier = form.getOrDefault("code_verifier", "");
		boolean pkceOk = !verifier.isEmpty() && GoogleLoginService.challenge(verifier).equals(expectedChallenge);
		if (CODE.equals(form.get("code")) && "authorization_code".equals(form.get("grant_type")) && pkceOk) {
			send(exchange, 200, "{\"access_token\":\"" + TOKEN + "\",\"token_type\":\"Bearer\",\"expires_in\":3599}");
		} else {
			send(exchange, 400, "{\"error\":\"invalid_grant\"}");
		}
	}

	private void userinfo(HttpExchange exchange) throws IOException {
		if (!("Bearer " + TOKEN).equals(exchange.getRequestHeaders().getFirst("Authorization"))) {
			send(exchange, 401, "{\"error\":\"invalid_token\"}");
			return;
		}
		send(exchange, 200, "{\"sub\":\"" + sub + "\",\"email\":\"" + email + "\",\"email_verified\":true,\"name\":\"" + name + "\"}");
	}

	private static Map<String, String> parseForm(String body) {
		Map<String, String> form = new LinkedHashMap<>();
		for (String pair : body.split("&")) {
			int at = pair.indexOf('=');
			if (at > 0) {
				form.put(URLDecoder.decode(pair.substring(0, at), StandardCharsets.UTF_8),
						URLDecoder.decode(pair.substring(at + 1), StandardCharsets.UTF_8));
			}
		}
		return form;
	}

	private static void send(HttpExchange exchange, int status, String body) throws IOException {
		byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
		exchange.getResponseHeaders().add("Content-Type", "application/json");
		exchange.sendResponseHeaders(status, bytes.length);
		try (OutputStream out = exchange.getResponseBody()) {
			out.write(bytes);
		}
	}
}
