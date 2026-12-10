package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.ssafy.jobslab.domain.notification.service.NotificationService;

/**
 * SSE 알림 스트림 (WD-01, API 명세 2.15 "실시간(SSE)"). 실제 로그인으로 만든 세션(SecurityConfig 의 users 재조회·인가 규칙을 모두 지남)으로
 * GET /api/notifications/stream 을 열어 두고, 알림 저장·읽음 처리가 열린 연결에 이벤트로 오는지 본다.
 * 저장(NotificationService.create)은 REQUIRES_NEW 라 테스트 트랜잭션 안의 행을 못 보므로 이 클래스는 @Transactional 을 붙이지 않고
 * 매번 새 회원(UUID 로그인 아이디)을 만든다. 연결 목록 규칙(상한·heartbeat·정리)은 NotificationStreamTest 가 가짜 연결로 본다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class NotificationStreamApiTest {
    static final String PASSWORD = "password123";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;
    @Autowired NotificationService notifications;

    /** 로그인한 한 사람: 세션과 CSRF 쿠키. */
    record Me(long id, MockHttpSession session, Cookie csrf) {}

    Me newUser() throws Exception {
        String login = "sse-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode(PASSWORD), "name", "닉네임");
        long id = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
        Cookie csrf = mvc.perform(get("/api/auth/csrf")).andReturn().getResponse().getCookie("XSRF-TOKEN");
        MvcResult result = mvc.perform(post("/api/auth/login").cookie(csrf).header("X-XSRF-TOKEN", csrf.getValue())
                .contentType(MediaType.APPLICATION_JSON).content("{\"loginId\":\"" + login + "\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isOk()).andReturn();
        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        // 로그인 응답이 CSRF 쿠키를 바꾸므로 새 토큰을 다시 받는다
        Cookie fresh = mvc.perform(get("/api/auth/csrf").session(session)).andReturn().getResponse().getCookie("XSRF-TOKEN");
        return new Me(id, session, fresh);
    }

    long otherUser() {
        String login = "sse-actor-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, "x", "name", "김멘토");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    /** 스트림을 연다(탭 하나). 응답은 닫히지 않고 이벤트가 올 때마다 본문이 늘어난다. */
    MvcResult open(Me me) throws Exception {
        MvcResult result = mvc.perform(get("/api/notifications/stream").accept(MediaType.TEXT_EVENT_STREAM).session(me.session()))
                .andExpect(request().asyncStarted()).andReturn();
        return result;
    }

    /**
     * 지금까지 온 본문. 25초마다 모든 연결에 가는 heartbeat 주석(": ping")은 뺀다. 이 클래스의 연결은 테스트가 끝나도 열려 있고
     * 같은 컨텍스트를 같이 쓰므로 ping 이 어느 순간에든 끝에 붙을 수 있다. 그러면 endsWith 로 "마지막 이벤트"를 보는 확인이
     * 이벤트 순서와 상관없이 가끔 실패한다(heartbeat 자체는 NotificationStreamTest 가 본다).
     */
    String body(MvcResult stream) throws Exception {
        return stream.getResponse().getContentAsString(StandardCharsets.UTF_8).replace(":ping\n\n", "");
    }

    /** 전송은 커밋 뒤 별도 스레드(AfterCommit)에서 하므로 도착을 기다린다. 부정 확인(안 온다)은 보낼 일이 아예 안 생긴 경우에만 즉시 본다. */
    void awaitBody(MvcResult stream, java.util.function.Predicate<String> condition) {
        org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(5)).untilAsserted(() -> assertThat(condition.test(body(stream))).as(body(stream)).isTrue());
    }

    MockHttpServletRequestBuilder withCsrf(MockHttpServletRequestBuilder builder, Me me) {
        return builder.session(me.session()).cookie(me.csrf()).header("X-XSRF-TOKEN", me.csrf().getValue());
    }

    /**
     * 연결 전에 있어야 하는 알림은 DB 에 바로 넣는다. notifications.create 로 만들면 커밋 뒤 실시간 전송이 별도 스레드(AfterCommit)에서
     * 늦게 돌아, 그 사이 연 연결에 알림 이벤트와 unread-count 가 한 번 더 가서 본문 확인이 가끔 깨진다. 새 알림이 오는 경로는 create 로 보는 테스트가 따로 본다.
     */
    void insertNotification(long userId, long actorId, String type, String targetType, long targetId) {
        db.update("INSERT INTO notification(user_id,type,target_type,target_id,actor_id,message) VALUES (?,?,?,?,?,?)",
                userId, type, targetType, targetId, actorId, "사전 알림");
    }

    long count(String sql, Object... args) { return db.queryForObject(sql, Long.class, args); }

    // ---- 연결 ----

    /** 이 클래스는 @Transactional 이 아니라 직접 커밋하므로, 만든 회원·알림을 지운다. 회원 수를 세는 다른 테스트(AdminUserApiTest 등)를 깨지 않게 한다. */
    @AfterEach void cleanUp() {
        String ids = "SELECT id FROM users WHERE login_id LIKE 'sse-%'";
        db.update("DELETE FROM notification WHERE user_id IN (" + ids + ") OR actor_id IN (" + ids + ")");
        db.update("DELETE FROM ai_job WHERE owner_id IN (" + ids + ")");
        db.update("DELETE FROM users WHERE login_id LIKE 'sse-%'");
    }

    @Test void 비로그인_연결은_Accept가_event_stream이어도_401_JSON() throws Exception {
        mvc.perform(get("/api/notifications/stream").accept(MediaType.TEXT_EVENT_STREAM)).andExpect(status().isUnauthorized())
                .andExpect(header().string("Content-Type", org.hamcrest.Matchers.containsString("application/json")))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test void 컨트롤러에서_난_오류도_Accept가_event_stream이어도_JSON_오류로_나간다() throws Exception {
        // 인증은 됐지만 활성 회원이 아닌 이름: CurrentUser 가 ApiException(401)을 던진다. 406 같은 다른 상태로 바뀌지 않는지 본다.
        mvc.perform(get("/api/notifications/stream").accept(MediaType.TEXT_EVENT_STREAM).with(user("sse-nobody")))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test void 연결하면_헤더와_함께_retry와_현재_안_읽은_수가_먼저_온다() throws Exception {
        Me me = newUser();
        long actor = otherUser();
        insertNotification(me.id(), actor, NotificationType.FOLLOWED.name(), TargetType.USER.name(), actor);

        MvcResult stream = open(me);

        assertThat(stream.getResponse().getContentType()).startsWith("text/event-stream").containsIgnoringCase("charset=UTF-8");
        assertThat(stream.getResponse().getHeader("Cache-Control")).isEqualTo("no-cache");
        assertThat(stream.getResponse().getHeader("X-Accel-Buffering")).isEqualTo("no");
        assertThat(body(stream)).isEqualTo("retry:3000\n\nevent:unread-count\ndata: {\"count\":1}\n\n");
    }

    // ---- 새 알림 ----

    @Test void 새_알림이_저장되면_열린_모든_탭에_notification과_unread_count가_온다_한글도_그대로() throws Exception {
        Me me = newUser();
        Me bystander = newUser();
        long actor = otherUser();
        MvcResult tab1 = open(me), tab2 = open(me), others = open(bystander);

        assertThat(notifications.create(me.id(), NotificationType.POST_COMMENT, TargetType.POST, 7, actor, null)).isTrue();

        long id = count("SELECT MAX(id) FROM notification WHERE user_id=?", me.id());
        String expected = "id:" + id + "\nevent:notification\ndata: {\"id\":" + id + ",\"type\":\"POST_COMMENT\",\"targetType\":\"POST\",\"targetId\":7,\"actorId\":" + actor
                + ",\"actorNickname\":\"김멘토\",\"message\":\"내 글에 새 댓글이 달렸어요.\",\"readAt\":null,\"createdAt\":\"";
        for (MvcResult tab : List.of(tab1, tab2)) {
            awaitBody(tab, b -> b.contains(expected) && b.endsWith("event:unread-count\ndata: {\"count\":1}\n\n"));
        }
        assertThat(body(others)).doesNotContain("event:notification").doesNotContain("\"count\":1");
    }

    @Test void AI_작업_알림의_notification_이벤트에도_기능과_이동용_id가_들어_있다() throws Exception {
        Me me = newUser();
        db.update("INSERT INTO ai_job(owner_id,job_role_id,experiment_id,feature,status,idempotency_key) VALUES (?,1,52,'RETRO','SUCCEEDED',?)", me.id(), "sse-ids-" + UUID.randomUUID());
        long job = count("SELECT MAX(id) FROM ai_job WHERE owner_id=?", me.id());
        MvcResult tab = open(me);

        assertThat(notifications.create(me.id(), NotificationType.AI_JOB_SUCCEEDED, TargetType.AI_JOB, job, null, null)).isTrue();

        awaitBody(tab, b -> b.contains("\"aiFeature\":\"RETRO\"") && b.contains("\"jobRoleId\":1") && b.contains("\"experimentId\":52")
                && b.contains("\"experienceId\":null") && b.endsWith("event:unread-count\ndata: {\"count\":1}\n\n"));
    }

    @Test void 저장하지_않은_알림은_보내지_않는다_자기_자신과_중복_키() throws Exception {
        Me me = newUser();
        long actor = otherUser();
        MvcResult stream = open(me);
        String initial = body(stream);

        assertThat(notifications.create(me.id(), NotificationType.FOLLOWED, TargetType.USER, me.id(), me.id(), null)).isFalse(); // 내가 나에게
        assertThat(body(stream)).isEqualTo(initial);

        assertThat(notifications.create(me.id(), NotificationType.FEEDBACK_ADOPTED, TargetType.EXPERIENCE, 1, actor, "FEEDBACK_ADOPTED:77")).isTrue();
        awaitBody(stream, b -> b.contains("event:notification") && b.endsWith("event:unread-count\ndata: {\"count\":1}\n\n"));
        String afterFirst = body(stream);
        assertThat(notifications.create(me.id(), NotificationType.FEEDBACK_ADOPTED, TargetType.EXPERIENCE, 1, actor, "FEEDBACK_ADOPTED:77")).isFalse(); // 같은 키
        assertThat(body(stream)).isEqualTo(afterFirst);
    }

    // ---- 읽음 ----

    @Test void 읽음_처리하면_그_회원의_모든_탭에_줄어든_unread_count가_온다() throws Exception {
        Me me = newUser();
        long actor = otherUser();
        insertNotification(me.id(), actor, NotificationType.POST_COMMENT.name(), TargetType.POST.name(), 1);
        insertNotification(me.id(), actor, NotificationType.POST_COMMENT.name(), TargetType.POST.name(), 2);
        long first = count("SELECT MIN(id) FROM notification WHERE user_id=?", me.id());
        MvcResult tab1 = open(me), tab2 = open(me);
        assertThat(body(tab1)).endsWith("\"count\":2}\n\n");

        mvc.perform(withCsrf(patch("/api/notifications/{id}/read", first), me)).andExpect(status().isOk());

        awaitBody(tab1, b -> b.endsWith("event:unread-count\ndata: {\"count\":1}\n\n"));
        awaitBody(tab2, b -> b.endsWith("event:unread-count\ndata: {\"count\":1}\n\n"));

        mvc.perform(withCsrf(patch("/api/notifications/read-all"), me)).andExpect(status().isOk()).andExpect(jsonPath("$.updatedCount").value(1));

        awaitBody(tab1, b -> b.endsWith("event:unread-count\ndata: {\"count\":0}\n\n"));
        awaitBody(tab2, b -> b.endsWith("event:unread-count\ndata: {\"count\":0}\n\n"));
    }

    // ---- 상한·종료 ----

    @Test void 탭을_여섯_개_열면_가장_오래된_탭에_bye가_가고_그_연결은_비동기_디스패치로_끝난다() throws Exception {
        Me me = newUser();
        List<MvcResult> tabs = new ArrayList<>();
        for (int i = 0; i < 6; i++) tabs.add(open(me));

        MvcResult oldest = tabs.get(0);
        assertThat(body(oldest)).endsWith("event:bye\ndata: {\"reason\":\"TOO_MANY_CONNECTIONS\"}\n\n");
        for (MvcResult tab : tabs.subList(1, 6)) assertThat(body(tab)).doesNotContain("event:bye");

        // 연결이 끝날 때 서블릿 컨테이너가 하는 ASYNC 디스패치. 인가 규칙이 이 디스패치를 막지 않아야 한다(SecurityConfig 주석).
        mvc.perform(asyncDispatch(oldest)).andExpect(status().isOk());
    }
}
