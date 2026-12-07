package com.ssafy.jobslab.domain.notification.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.function.Consumer;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationItem;

import tools.jackson.databind.json.JsonMapper;

/**
 * SSE 연결 목록(NotificationStream)의 규칙을 Spring 없이 본다 (WD-01): 연결 상한·bye, 회원별 전달, heartbeat,
 * 완료·타임아웃·오류 때 정리, 보내다 실패한 연결 제거. 진짜 응답 헤더·본문 형식은 NotificationStreamApiTest 가 본다.
 * 가짜 연결(FakeEmitter)은 보낸 내용을 글자로 모으고, 완료·타임아웃 콜백을 테스트가 직접 부를 수 있게 붙잡는다.
 */
class NotificationStreamTest {

    static class FakeEmitter extends SseEmitter {
        final List<String> frames = new ArrayList<>();
        boolean completed;
        boolean failSends;
        Runnable onTimeoutCallback;
        Runnable onCompletionCallback;
        Consumer<Throwable> onErrorCallback;

        FakeEmitter() { super(1000L); }

        @Override public void send(SseEventBuilder builder) throws IOException {
            if (failSends) throw new IOException("broken pipe");
            frames.add(builder.build().stream().map(d -> String.valueOf(d.getData())).collect(Collectors.joining()));
        }
        @Override public synchronized void complete() { completed = true; }
        @Override public synchronized void onTimeout(Runnable callback) { onTimeoutCallback = callback; }
        @Override public synchronized void onCompletion(Runnable callback) { onCompletionCallback = callback; }
        @Override public synchronized void onError(Consumer<Throwable> callback) { onErrorCallback = callback; }

        String all() { return String.join("", frames); }
    }

    final Deque<FakeEmitter> made = new ArrayDeque<>();
    final List<FakeEmitter> opened = new ArrayList<>();
    NotificationStream stream;

    @BeforeEach void setUp() {
        // 상한 3개, 자동 heartbeat 끔(heartbeat() 를 직접 부른다)
        stream = new NotificationStream(JsonMapper.builder().build(), 3, 1000L, 0) {
            @Override SseEmitter newEmitter(long timeoutMillis) {
                FakeEmitter fake = new FakeEmitter();
                opened.add(fake);
                return fake;
            }
        };
    }

    @AfterEach void tearDown() { stream.shutdown(); }

    FakeEmitter open(long user, int unread) { return (FakeEmitter) stream.open(user, () -> unread); }

    NotificationItem item(long id) {
        return new NotificationItem(id, "POST_COMMENT", "POST", 7, 12L, "김멘토", "내 글에 새 댓글이 달렸어요.", null, LocalDateTime.of(2026, 12, 5, 10, 0),
                null, null, null, null, null, null);
    }

    @Test void 연결하면_retry와_안_읽은_수를_그_연결에만_보낸다() {
        FakeEmitter first = open(1, 2);
        FakeEmitter second = open(1, 5);

        assertThat(first.frames).containsExactly("retry:3000\n\n", "event:unread-count\ndata: {\"count\":2}\n\n");
        assertThat(second.frames).containsExactly("retry:3000\n\n", "event:unread-count\ndata: {\"count\":5}\n\n");
        assertThat(stream.connectionCount(1)).isEqualTo(2);
    }

    @Test void 새_알림은_그_회원의_모든_연결에만_가고_이벤트_id는_알림_id다() {
        FakeEmitter tab1 = open(1, 0), tab2 = open(1, 0), someoneElse = open(2, 0);

        stream.sendNotification(1, item(42));
        stream.sendUnreadCount(1, 3);

        String expected = "id:42\nevent:notification\ndata: {\"id\":42,\"type\":\"POST_COMMENT\",\"targetType\":\"POST\",\"targetId\":7,\"actorId\":12,"
                + "\"actorNickname\":\"김멘토\",\"message\":\"내 글에 새 댓글이 달렸어요.\",\"readAt\":null,\"createdAt\":\"2026-12-05T10:00:00\","
                + "\"aiFeature\":null,\"snapshotId\":null,\"jobRoleId\":null,\"postingId\":null,\"experienceId\":null,\"experimentId\":null}\n\n";
        assertThat(tab1.all()).contains(expected).endsWith("event:unread-count\ndata: {\"count\":3}\n\n");
        assertThat(tab2.all()).contains(expected).endsWith("event:unread-count\ndata: {\"count\":3}\n\n");
        assertThat(someoneElse.all()).doesNotContain("notification").doesNotContain("\"count\":3");
        // unread-count 이벤트에는 id 줄이 없다(Last-Event-ID 는 항상 마지막 알림 id)
        assertThat(tab1.frames.get(tab1.frames.size() - 1)).doesNotContain("id:");
    }

    @Test void 연결이_없는_회원에게_보내도_아무_일이_없다() {
        assertThat(stream.hasConnections(9)).isFalse();

        stream.sendNotification(9, item(1));
        stream.sendUnreadCount(9, 1);

        assertThat(stream.hasConnections(9)).isFalse();
    }

    @Test void 상한을_넘으면_가장_오래된_연결에_bye를_보내고_닫는다() {
        FakeEmitter c1 = open(1, 0), c2 = open(1, 0), c3 = open(1, 0);
        assertThat(stream.connectionCount(1)).isEqualTo(3);

        FakeEmitter c4 = open(1, 0);

        assertThat(c1.all()).endsWith("event:bye\ndata: {\"reason\":\"TOO_MANY_CONNECTIONS\"}\n\n");
        assertThat(c1.completed).isTrue();
        assertThat(c2.completed || c3.completed || c4.completed).isFalse();
        assertThat(stream.connectionCount(1)).isEqualTo(3);
        // 다른 회원의 연결 수에는 영향이 없다
        open(2, 0);
        assertThat(stream.connectionCount(2)).isEqualTo(1);
    }

    @Test void heartbeat는_모든_연결에_주석_ping을_보낸다() {
        FakeEmitter a = open(1, 0), b = open(2, 0);

        stream.heartbeat();

        assertThat(a.frames.get(a.frames.size() - 1)).isEqualTo(":ping\n\n");
        assertThat(b.frames.get(b.frames.size() - 1)).isEqualTo(":ping\n\n");
    }

    @Test void 완료_타임아웃_오류가_나면_연결을_목록에서_뺀다() {
        FakeEmitter completed = open(1, 0), timedOut = open(1, 0), errored = open(1, 0);

        completed.onCompletionCallback.run();
        assertThat(stream.connectionCount(1)).isEqualTo(2);

        timedOut.onTimeoutCallback.run();
        assertThat(stream.connectionCount(1)).isEqualTo(1);
        assertThat(timedOut.completed).isTrue(); // 타임아웃이면 서버가 complete 한다(브라우저가 재연결)

        errored.onErrorCallback.accept(new IOException("reset"));
        assertThat(stream.connectionCount(1)).isZero();
        assertThat(stream.hasConnections(1)).isFalse();
    }

    @Test void 보내다_실패한_연결만_빠지고_다른_연결은_계속_받는다() {
        FakeEmitter broken = open(1, 0), healthy = open(1, 0);
        broken.failSends = true;

        stream.sendNotification(1, item(5));

        assertThat(stream.connectionCount(1)).isEqualTo(1);
        assertThat(broken.completed).isTrue();
        assertThat(healthy.all()).contains("id:5\nevent:notification");
    }

    @Test void 안_읽은_수를_세다_실패하면_연결이_남지_않는다() {
        assertThatThrownBy(() -> stream.open(1, () -> { throw new IllegalStateException("db down"); })).isInstanceOf(IllegalStateException.class);
        assertThat(stream.connectionCount(1)).isZero();
    }

    @Test void 회원의_연결을_모두_bye와_함께_닫고_다른_회원은_그대로_둔다() {
        FakeEmitter a1 = open(1, 0), a2 = open(1, 0), other = open(2, 0);

        stream.close(1, "LOGGED_OUT");

        assertThat(a1.all()).endsWith("event:bye\ndata: {\"reason\":\"LOGGED_OUT\"}\n\n");
        assertThat(a2.all()).endsWith("event:bye\ndata: {\"reason\":\"LOGGED_OUT\"}\n\n");
        assertThat(a1.completed && a2.completed).isTrue();
        assertThat(stream.hasConnections(1)).isFalse();
        assertThat(other.completed).isFalse();
        assertThat(stream.connectionCount(2)).isEqualTo(1);
        // 다시 연결하면 새 연결로 받는다
        open(1, 0);
        assertThat(stream.connectionCount(1)).isEqualTo(1);
    }

    @Test void 연결이_없는_회원을_닫아도_아무_일이_없다() {
        stream.close(9, "LOGGED_OUT");
        assertThat(stream.hasConnections(9)).isFalse();
    }

    @Test void 종료하면_모든_연결을_닫는다() {
        FakeEmitter a = open(1, 0), b = open(2, 0);

        stream.shutdown();

        assertThat(a.completed).isTrue();
        assertThat(b.completed).isTrue();
        assertThat(stream.hasConnections(1)).isFalse();
    }

    @Test void 마지막_연결이_끝나는_순간과_새_연결이_겹쳐도_새_연결은_알림을_받는다() throws Exception {
        // Codex 지적: 예전엔 목록을 꺼낸 뒤 add 하는 사이에 remove 가 키를 지우면 새 연결이 끊어진 목록에 들어갔다.
        int rounds = 300;
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            for (int i = 0; i < rounds; i++) {
                long user = 1000 + i;
                FakeEmitter last = (FakeEmitter) stream.open(user, () -> 0);
                java.util.concurrent.CountDownLatch go = new java.util.concurrent.CountDownLatch(1);
                java.util.concurrent.Future<?> closing = pool.submit(() -> { go.await(); last.onCompletionCallback.run(); return null; });
                java.util.concurrent.Future<SseEmitter> opening = pool.submit(() -> { go.await(); return stream.open(user, () -> 0); });
                go.countDown();
                closing.get();
                FakeEmitter replacement = (FakeEmitter) opening.get();

                assertThat(stream.hasConnections(user)).as("round %d", i).isTrue();
                stream.sendNotification(user, item(i + 1));
                assertThat(replacement.all()).as("round %d", i).contains("event:notification");
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test void 안_읽은_수는_보내는_순간_세고_같은_회원은_한_줄로_세운다() throws Exception {
        FakeEmitter tab = open(1, 0);
        java.util.concurrent.atomic.AtomicInteger db = new java.util.concurrent.atomic.AtomicInteger(2);
        java.util.concurrent.CountDownLatch firstInside = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch releaseFirst = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            // 첫 호출은 세는 도중 멈춘다. 그 사이 둘째 호출이 들어와도 첫 호출이 끝나기 전에는 세지 못한다.
            java.util.concurrent.Future<?> first = pool.submit(() -> stream.refreshUnreadCount(1, () -> {
                int seen = db.get();
                firstInside.countDown();
                try { releaseFirst.await(); } catch (InterruptedException e) { throw new IllegalStateException(e); }
                return seen;
            }));
            firstInside.await();
            db.set(0); // 첫 호출이 세고 난 뒤 다른 탭의 읽음 처리가 커밋됐다
            java.util.concurrent.Future<?> second = pool.submit(() -> stream.refreshUnreadCount(1, db::get));
            Thread.sleep(100);
            assertThat(second.isDone()).isFalse();
            releaseFirst.countDown();
            first.get();
            second.get();
        } finally {
            pool.shutdownNow();
        }
        // 마지막으로 간 값이 DB 의 실제 값(0)이다.
        assertThat(tab.frames.get(tab.frames.size() - 1)).contains("{\"count\":0}");
        assertThat(tab.frames.get(tab.frames.size() - 2)).contains("{\"count\":2}");
    }

    @Test void 연결을_여는_중_센_처음_수가_그_사이_간_새_값을_덮어쓰지_못한다() throws Exception {
        // Codex 지적: open 이 2 를 센 뒤, 다른 탭의 읽음 처리로 refresh 가 1 을 먼저 보내면 나중에 도착한 옛 값 2 가 남았다.
        java.util.concurrent.atomic.AtomicInteger db = new java.util.concurrent.atomic.AtomicInteger(2);
        java.util.concurrent.CountDownLatch counted = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.CountDownLatch proceed = new java.util.concurrent.CountDownLatch(1);
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        try {
            java.util.concurrent.Future<SseEmitter> opening = pool.submit(() -> stream.open(1, () -> {
                int seen = db.get();
                counted.countDown();
                try { proceed.await(); } catch (InterruptedException e) { throw new IllegalStateException(e); }
                return seen;
            }));
            counted.await();
            db.set(1); // 다른 탭의 읽음 처리가 커밋됐다
            java.util.concurrent.Future<?> refreshing = pool.submit(() -> stream.refreshUnreadCount(1, db::get));
            Thread.sleep(100);
            assertThat(refreshing.isDone()).isFalse(); // open 이 잠금을 쥐고 있어 기다린다
            proceed.countDown();
            FakeEmitter tab = (FakeEmitter) opening.get();
            refreshing.get();
            assertThat(tab.frames.get(tab.frames.size() - 1)).contains("{\"count\":1}");
        } finally {
            pool.shutdownNow();
        }
    }
}
