package com.ssafy.jobslab.domain.notification.service;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.function.IntSupplier;

import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter.SseEventBuilder;

import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationItem;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.UnreadCount;

import tools.jackson.databind.ObjectMapper;

/**
 * 열려 있는 SSE 연결을 회원별로 들고 있다가 알림을 밀어 주는 곳 (WD-01, API 명세 2.15 "실시간(SSE)").
 * <p>
 * 연결 목록은 서버 메모리에만 있다(서버 한 대 가정). 회원 한 명이 탭마다 연결을 열 수 있고 최대 {@value #MAX_CONNECTIONS}개다.
 * 넘으면 가장 오래된 연결에 {@code event: bye} 를 보내고 닫는다(그 탭이 곧바로 다시 붙어 서로 밀어내지 않도록 프론트가 bye 를 보면 재연결하지 않는다).
 * 연결은 {@value #TIMEOUT_MINUTES}분 뒤 서버가 끝내 세션 만료를 다시 확인받게 하고, {@value #HEARTBEAT_SECONDS}초마다 {@code : ping} 주석을 보내
 * 프록시의 유휴 제한(60초)에 끊기지 않게 한다. 보내다 실패한 연결(브라우저가 닫힘)은 목록에서 뺀다.
 * <p>
 * 이 클래스는 DB 를 읽지 않는다. 보낼 내용(알림·안 읽은 수)은 호출하는 쪽이 정해서 넘긴다.
 */
@Component
public class NotificationStream {

	private static final Logger log = LoggerFactory.getLogger(NotificationStream.class);

	static final int MAX_CONNECTIONS = 5;
	static final long TIMEOUT_MINUTES = 30;
	static final long HEARTBEAT_SECONDS = 25;
	/** 끊긴 뒤 브라우저가 다시 연결하기까지 기다릴 시간(밀리초). */
	static final long RETRY_MILLIS = 3000;

	private final ObjectMapper json;
	private final int maxConnections;
	private final long timeoutMillis;
	private final Map<Long, CopyOnWriteArrayList<SseEmitter>> connections = new ConcurrentHashMap<>();
	/** 회원별 세기+보내기를 한 줄로 세우는 잠금. 회원마다 만들지 않고 번호로 나눠 개수를 고정한다. */
	private final Object[] unreadLocks = newLocks(64);
	private final ScheduledExecutorService heartbeats;

	@Autowired
	public NotificationStream(ObjectMapper json) {
		this(json, MAX_CONNECTIONS, TimeUnit.MINUTES.toMillis(TIMEOUT_MINUTES), HEARTBEAT_SECONDS);
	}

	/** 테스트에서 숫자를 바꾸려고 연다. heartbeatSeconds 가 0 이하면 자동 heartbeat 를 돌리지 않는다. */
	NotificationStream(ObjectMapper json, int maxConnections, long timeoutMillis, long heartbeatSeconds) {
		this.json = json;
		this.maxConnections = maxConnections;
		this.timeoutMillis = timeoutMillis;
		if (heartbeatSeconds > 0) {
			this.heartbeats = Executors.newSingleThreadScheduledExecutor(runnable -> {
				Thread thread = new Thread(runnable, "notification-sse-heartbeat");
				thread.setDaemon(true);
				return thread;
			});
			heartbeats.scheduleAtFixedRate(this::heartbeat, heartbeatSeconds, heartbeatSeconds, TimeUnit.SECONDS);
		} else {
			this.heartbeats = null;
		}
	}

	/** 새 연결을 목록에 넣고 retry 와 지금 안 읽은 수를 이 연결에만 보낸다. */
	public SseEmitter open(long userId, IntSupplier unreadCount) {
		SseEmitter emitter = newEmitter(timeoutMillis);
		emitter.onCompletion(() -> remove(userId, emitter));
		emitter.onError(error -> remove(userId, emitter));
		emitter.onTimeout(() -> {
			remove(userId, emitter);
			emitter.complete();
		});
		// 등록을 먼저 하고 안 읽은 수를 센다: 그 사이에 생긴 알림은 notification 이벤트로 오고, 수에는 이미 포함돼 어긋나도 한 번 더 맞춰진다.
		register(userId, emitter);
		if (send(userId, emitter, SseEmitter.event().reconnectTime(RETRY_MILLIS))) {
			// 처음 수도 refreshUnreadCount 와 같은 잠금 안에서 세고 보낸다. 잠금 밖이면 먼저 센 옛 값이
			// 그 사이에 간 새 값을 덮어쓸 수 있다(Codex 지적).
			synchronized (lockFor(userId)) {
				int count;
				try {
					count = unreadCount.getAsInt();
				} catch (RuntimeException e) {
					// 세지 못하면 연결을 돌려주지 못하므로(컨트롤러가 오류 응답) 목록에 남기지 않는다.
					remove(userId, emitter);
					throw e;
				}
				send(userId, emitter, unreadCountEvent(count));
			}
		}
		return emitter;
	}

	/** 그 회원의 열린 연결 전부에 새 알림을 보낸다. 이벤트 id 는 알림 id 다(Last-Event-ID). */
	public void sendNotification(long userId, NotificationItem item) {
		sendToUser(userId, () -> SseEmitter.event().id(String.valueOf(item.id())).name("notification").data(write(item)));
	}

	/** 그 회원의 열린 연결 전부에 안 읽은 수를 보낸다. id 를 붙이지 않아 Last-Event-ID 는 늘 마지막 알림 id 로 남는다. */
	public void sendUnreadCount(long userId, int count) {
		sendToUser(userId, () -> unreadCountEvent(count));
	}

	/**
	 * 안 읽은 수를 지금 세어서 보낸다. 같은 회원의 세기+보내기를 한 번에 하나씩만 하게 잠근다.
	 * 읽음 처리 트랜잭션이 커밋되기 전에 센 값은 다른 탭의 아직 커밋 안 된 읽음 처리를 못 봐서 어긋날 수 있다.
	 * 그래서 커밋 뒤에 이 메서드를 부르면, 마지막으로 보내는 쪽은 앞선 커밋이 모두 끝난 뒤에 센 값을 보낸다(Codex 지적).
	 */
	public void refreshUnreadCount(long userId, IntSupplier count) {
		synchronized (lockFor(userId)) {
			sendUnreadCount(userId, count.getAsInt());
		}
	}

	/** 열린 연결이 있는지. 없으면 보낼 내용을 만들 필요가 없다. */
	public boolean hasConnections(long userId) {
		return connections.containsKey(userId);
	}

	int connectionCount(long userId) {
		List<SseEmitter> list = connections.get(userId);
		return list == null ? 0 : list.size();
	}

	/** 모든 연결에 주석 한 줄(: ping)을 보낸다. 브라우저는 무시한다. */
	void heartbeat() {
		for (Map.Entry<Long, CopyOnWriteArrayList<SseEmitter>> entry : connections.entrySet()) {
			for (SseEmitter emitter : entry.getValue()) {
				send(entry.getKey(), emitter, SseEmitter.event().comment("ping"));
			}
		}
	}

	@PreDestroy
	void shutdown() {
		if (heartbeats != null) {
			heartbeats.shutdownNow();
		}
		for (CopyOnWriteArrayList<SseEmitter> list : connections.values()) {
			for (SseEmitter emitter : list) {
				try {
					emitter.complete();
				} catch (RuntimeException e) {
					log.debug("SSE 연결 종료 중 오류", e);
				}
			}
		}
		connections.clear();
	}

	/** 테스트에서 가짜 연결로 바꿀 수 있게 열어 둔다. */
	SseEmitter newEmitter(long timeoutMillis) {
		return new SseEmitter(timeoutMillis);
	}

	/**
	 * 연결을 목록에 넣고 상한을 넘으면 가장 오래된 연결을 뺀다. 넣기·빼기는 map 의 compute 안에서 한다.
	 * remove() 도 같은 키의 computeIfPresent 라서 서로 순서가 갈린다: 마지막 연결이 끝나며 키가 지워지는 순간과 겹쳐도
	 * 새 연결이 지워진 목록에 들어가 아무것도 못 받는 일이 없다(Codex 지적). 네트워크 쓰기는 compute 밖에서 한다.
	 */
	private void register(long userId, SseEmitter emitter) {
		List<SseEmitter> evicted = new ArrayList<>();
		connections.compute(userId, (id, list) -> {
			CopyOnWriteArrayList<SseEmitter> target = list == null ? new CopyOnWriteArrayList<>() : list;
			target.add(emitter);
			while (target.size() > maxConnections) {
				evicted.add(target.remove(0));
			}
			return target;
		});
		for (SseEmitter oldest : evicted) {
			sayByeAndComplete(userId, oldest, "TOO_MANY_CONNECTIONS");
		}
	}

	/**
	 * 그 회원의 열린 연결을 모두 닫는다(로그아웃·탈퇴). 목록에서 먼저 뺀 뒤 연결마다 {@code event: bye} 를 보내고 끝낸다.
	 * 프론트는 bye 를 보면 재연결하지 않는다. 같은 회원의 다른 브라우저 세션 연결도 함께 닫힌다(연결을 세션별로 구분하지 않는다).
	 */
	public void close(long userId, String reason) {
		List<SseEmitter> removed = connections.remove(userId);
		if (removed == null) {
			return;
		}
		for (SseEmitter emitter : removed) {
			sayByeAndComplete(userId, emitter, reason);
		}
	}

	/**
	 * 비밀번호가 바뀌었을 때 그 회원의 연결을 bye 없이 끊는다. 브라우저는 스스로 다시 붙고,
	 * 로그인이 이어지는 기기만 다시 연결된다(끊긴 세션은 401).
	 */
	public void disconnect(long userId) {
		List<SseEmitter> removed = connections.remove(userId);
		if (removed != null) {
			removed.forEach(SseEmitter::complete);
		}
	}

	private void sayByeAndComplete(long userId, SseEmitter emitter, String reason) {
		try {
			synchronized (emitter) {
				emitter.send(SseEmitter.event().name("bye").data("{\"reason\":\"" + reason + "\"}"));
			}
			emitter.complete();
		} catch (IOException | RuntimeException e) {
			log.debug("SSE 연결 종료 중 오류 userId={} reason={}", userId, reason, e);
		}
	}

	private static Object[] newLocks(int n) {
		Object[] locks = new Object[n];
		for (int i = 0; i < n; i++) {
			locks[i] = new Object();
		}
		return locks;
	}

	private Object lockFor(long userId) {
		return unreadLocks[(int) Math.floorMod(userId, (long) unreadLocks.length)];
	}

	private void remove(long userId, SseEmitter emitter) {
		connections.computeIfPresent(userId, (id, list) -> {
			list.remove(emitter);
			return list.isEmpty() ? null : list;
		});
	}

	private void sendToUser(long userId, java.util.function.Supplier<SseEventBuilder> event) {
		List<SseEmitter> list = connections.get(userId);
		if (list == null) {
			return;
		}
		for (SseEmitter emitter : list) {
			send(userId, emitter, event.get());
		}
	}

	/** 한 연결에 보낸다. 실패하면(브라우저가 이미 닫힘 등) 목록에서 빼고 false. 한 연결의 실패가 다른 연결·알림 저장에 번지지 않는다. */
	private boolean send(long userId, SseEmitter emitter, SseEventBuilder event) {
		try {
			// 알림 전송 스레드와 heartbeat 스레드가 같은 연결에 동시에 쓰지 않게 한다.
			synchronized (emitter) {
				emitter.send(event);
			}
			return true;
		} catch (IOException | RuntimeException e) {
			remove(userId, emitter);
			try {
				emitter.complete();
			} catch (RuntimeException ignored) {
				// 이미 끝난 연결
			}
			log.debug("SSE 전송 실패, 연결을 정리한다 userId={}", userId, e);
			return false;
		}
	}

	private SseEventBuilder unreadCountEvent(int count) {
		return SseEmitter.event().name("unread-count").data(write(new UnreadCount(count)));
	}

	private String write(Object value) {
		return json.writeValueAsString(value);
	}
}
