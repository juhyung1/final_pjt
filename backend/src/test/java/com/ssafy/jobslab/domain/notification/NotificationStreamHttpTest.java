package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import com.ssafy.jobslab.domain.notification.service.NotificationService;

/**
 * SSE 를 진짜 톰캣과 HTTP 로 확인한다 (WD-01). MockMvc 는 서블릿 컨테이너가 하는 일(헤더 전송, 연결 종료 때의 ASYNC 디스패치와
 * 그때의 보안 필터 재실행)을 흉내만 내므로, 실제 포트로 EventSource 처럼 줄 단위로 읽어 본다.
 * 스트림은 별도 스레드가 줄을 큐에 모으고, 테스트는 필요한 줄이 올 때까지 기다린다.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class NotificationStreamHttpTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    @Autowired NotificationService notifications;

    /** 쿠키(JSESSIONID·XSRF-TOKEN)를 들고 다니는 브라우저 한 개. */
    HttpClient browser() {
        return HttpClient.newBuilder().cookieHandler(new CookieManager(null, CookiePolicy.ACCEPT_ALL)).build();
    }

    URI uri(String path) { return URI.create("http://localhost:" + port + path); }

    long login(HttpClient browser, String login) throws Exception {
        browser.send(HttpRequest.newBuilder(uri("/api/auth/csrf")).GET().build(), HttpResponse.BodyHandlers.discarding());
        String csrf = xsrf(browser);
        var response = browser.send(HttpRequest.newBuilder(uri("/api/auth/login")).header("Content-Type", "application/json")
                .header("X-XSRF-TOKEN", csrf).POST(HttpRequest.BodyPublishers.ofString("{\"loginId\":\"" + login + "\",\"password\":\"password123\"}")).build(),
                HttpResponse.BodyHandlers.discarding());
        assertThat(response.statusCode()).isEqualTo(200);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    String xsrf(HttpClient browser) {
        return browser.cookieHandler().map(h -> ((CookieManager) h).getCookieStore().getCookies().stream()
                .filter(c -> c.getName().equals("XSRF-TOKEN")).findFirst().orElseThrow().getValue()).orElseThrow();
    }

    /** 로그인한 브라우저로 쓰기 요청을 보낸다. CSRF 토큰을 새로 받아 헤더에 싣는다. */
    int send(HttpClient browser, String method, String path, String body) throws Exception {
        browser.send(HttpRequest.newBuilder(uri("/api/auth/csrf")).GET().build(), HttpResponse.BodyHandlers.discarding());
        var request = HttpRequest.newBuilder(uri(path)).header("Content-Type", "application/json").header("X-XSRF-TOKEN", xsrf(browser))
                .method(method, HttpRequest.BodyPublishers.ofString(body)).build();
        return browser.send(request, HttpResponse.BodyHandlers.discarding()).statusCode();
    }

    /** 스트림 한 개. 받은 줄이 lines 큐에 쌓이고, 연결이 끝나면 done 이 완료된다. */
    record Stream(BlockingQueue<String> lines, HttpResponse<?> response) {
        /** 큐에서 줄을 꺼내며 want 가 나올 때까지 기다린다. 그동안 받은 줄을 돌려준다. */
        List<String> readUntil(String want) throws Exception {
            List<String> seen = new ArrayList<>();
            long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
            while (System.nanoTime() < deadline) {
                String line = lines.poll(200, TimeUnit.MILLISECONDS);
                if (line == null) continue;
                seen.add(line);
                if (line.equals(want) || line.startsWith(want)) return seen;
            }
            throw new AssertionError("기다린 줄 '" + want + "' 이 오지 않았다. 받은 줄: " + seen);
        }
    }

    Stream open(HttpClient browser) throws Exception {
        BlockingQueue<String> lines = new LinkedBlockingQueue<>();
        // send 는 응답 헤더가 오면 돌아온다(본문은 계속 흘러온다). 줄 읽기는 별도 스레드가 한다.
        HttpResponse<java.io.InputStream> response = browser.send(
                HttpRequest.newBuilder(uri("/api/notifications/stream")).header("Accept", "text/event-stream").GET().build(),
                HttpResponse.BodyHandlers.ofInputStream());
        Thread reader = new Thread(() -> {
            try (var in = new java.io.BufferedReader(new java.io.InputStreamReader(response.body(), java.nio.charset.StandardCharsets.UTF_8))) {
                String line;
                while ((line = in.readLine()) != null) lines.add(line);
                lines.add("[closed]");
            } catch (java.io.IOException e) {
                lines.add("[error] " + e);
            }
        }, "sse-test-reader");
        reader.setDaemon(true);
        reader.start();
        return new Stream(lines, response);
    }

    String newUser() {
        String login = "sse-http-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "닉네임");
        return login;
    }

    /** 이 클래스는 @Transactional 이 아니라 직접 커밋하므로, 만든 회원·알림을 지운다. 회원 수를 세는 다른 테스트(AdminUserApiTest 등)를 깨지 않게 한다. */
    @AfterEach void cleanUp() {
        String ids = "SELECT id FROM users WHERE login_id LIKE 'sse-http-%'";
        db.update("DELETE FROM notification WHERE user_id IN (" + ids + ") OR actor_id IN (" + ids + ")");
        db.update("DELETE FROM users WHERE login_id LIKE 'sse-http-%'");
    }

    @Test void 진짜_HTTP로_연결하면_헤더_첫_이벤트_새_알림_한글이_줄_단위로_온다() throws Exception {
        HttpClient browser = browser();
        long me = login(browser, newUser());
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES ('sse-http-actor-" + me + "','x','n','김멘토')");
        long actor = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, "sse-http-actor-" + me);

        Stream stream = open(browser);
        List<String> first = stream.readUntil("data: {\"count\":0}");
        assertThat(first).contains("retry:3000", "event:unread-count");
        HttpResponse<?> response = stream.response();
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("Content-Type")).hasValueSatisfying(v -> assertThat(v).startsWith("text/event-stream").containsIgnoringCase("UTF-8"));
        assertThat(response.headers().firstValue("Cache-Control")).hasValue("no-cache");
        assertThat(response.headers().firstValue("X-Accel-Buffering")).hasValue("no");

        notifications.create(me, NotificationType.POST_COMMENT, TargetType.POST, 7, actor, null);

        List<String> pushed = stream.readUntil("data: {\"count\":1}");
        assertThat(pushed).anyMatch(l -> l.startsWith("id:")).contains("event:notification");
        assertThat(pushed).anyMatch(l -> l.startsWith("data: {\"id\":") && l.contains("\"actorNickname\":\"김멘토\"") && l.contains("내 글에 새 댓글이 달렸어요."));
    }

    @Test void 상한을_넘겨_서버가_연결을_끝내도_오류_없이_스트림이_닫힌다() throws Exception {
        HttpClient browser = browser();
        login(browser, newUser());
        Stream oldest = open(browser);
        oldest.readUntil("data: {\"count\":0}");
        for (int i = 0; i < 5; i++) open(browser).readUntil("data: {\"count\":0}");

        List<String> seen = oldest.readUntil("[closed]");
        assertThat(seen).contains("event:bye").contains("data: {\"reason\":\"TOO_MANY_CONNECTIONS\"}");
    }

    // 연결이 끝나는 줄은 [closed] 또는 [error] 다. 세션이 이미 끝나 서버가 연결을 닫을 때의 ASYNC 디스패치가 인증에서 거부될 수 있기 때문이다. 확인할 것은 bye 를 받고 끝난다는 점이다.
    @Test void 로그아웃하면_그_회원의_연결만_bye를_받고_닫힌다() throws Exception {
        HttpClient mine = browser(), other = browser();
        login(mine, newUser());
        long otherId = login(other, newUser());
        Stream mineStream = open(mine), otherStream = open(other);
        mineStream.readUntil("data: {\"count\":0}");
        otherStream.readUntil("data: {\"count\":0}");

        assertThat(send(mine, "POST", "/api/auth/logout", "")).isEqualTo(204);

        assertThat(mineStream.readUntil("[")).contains("event:bye").contains("data: {\"reason\":\"LOGGED_OUT\"}");
        // 다른 회원의 연결은 그대로 알림을 받는다
        notifications.create(otherId, NotificationType.FOLLOWED, TargetType.USER, 1, null, null);
        otherStream.readUntil("data: {\"count\":1}");
    }

    @Test void 탈퇴하면_연결이_bye를_받고_닫힌다() throws Exception {
        HttpClient browser = browser();
        login(browser, newUser());
        Stream stream = open(browser);
        stream.readUntil("data: {\"count\":0}");

        assertThat(send(browser, "DELETE", "/api/users/me", "{\"password\":\"password123\"}")).isEqualTo(204);

        assertThat(stream.readUntil("[")).contains("event:bye").contains("data: {\"reason\":\"WITHDRAWN\"}");
    }

    @Test void 탈퇴가_실패하면_연결은_그대로다() throws Exception {
        HttpClient browser = browser();
        long me = login(browser, newUser());
        Stream stream = open(browser);
        stream.readUntil("data: {\"count\":0}");

        assertThat(send(browser, "DELETE", "/api/users/me", "{\"password\":\"wrong-password\"}")).isEqualTo(400);

        notifications.create(me, NotificationType.FOLLOWED, TargetType.USER, 1, null, null);
        stream.readUntil("data: {\"count\":1}");
    }
}
