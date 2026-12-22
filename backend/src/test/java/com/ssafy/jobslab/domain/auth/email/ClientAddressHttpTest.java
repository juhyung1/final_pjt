package com.ssafy.jobslab.domain.auth.email;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

/**
 * 접속 주소별 제한이 기대는 동작을 실제 서버로 본다: 운영 설정(SERVER_FORWARD_HEADERS_STRATEGY=framework)에서는
 * 프록시(Caddy)가 새로 쓴 X-Forwarded-For 가 접속 주소가 된다. Caddy 는 브라우저가 보낸 값을 버리고 새로 쓴다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "server.forward-headers-strategy=framework")
@ActiveProfiles("test")
@Import(FakeMail.class)
class ClientAddressHttpTest {

	@LocalServerPort int port;
	@Autowired JdbcTemplate db;

	@Test
	void 제한은_프록시가_알려_준_접속_주소별로_센다() throws Exception {
		CookieManager cookies = new CookieManager();
		try (HttpClient client = HttpClient.newBuilder().cookieHandler(cookies).build()) {
			String base = "http://127.0.0.1:" + port;
			client.send(HttpRequest.newBuilder(URI.create(base + "/api/auth/csrf")).build(), HttpResponse.BodyHandlers.discarding());
			String csrf = cookies.getCookieStore().getCookies().stream().filter(c -> c.getName().equals("XSRF-TOKEN"))
					.findFirst().orElseThrow().getValue();
			for (String address : List.of("198.51.100.1", "198.51.100.1", "198.51.100.2")) {
				String body = "{\"email\":\"" + UUID.randomUUID() + "@example.com\"}";
				var response = client.send(HttpRequest.newBuilder(URI.create(base + "/api/auth/email/code"))
						.header("Content-Type", "application/json").header("X-XSRF-TOKEN", csrf)
						.header("X-Forwarded-For", address).POST(HttpRequest.BodyPublishers.ofString(body)).build(),
						HttpResponse.BodyHandlers.ofString());
				assertThat(response.statusCode()).isEqualTo(200);
			}
		}
		assertThat(db.queryForList("SELECT COUNT(*) FROM mail_request GROUP BY client_hash ORDER BY COUNT(*)", Integer.class))
				.containsExactly(1, 2);
	}
}
