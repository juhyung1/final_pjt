package com.ssafy.jobslab.domain.notification.service;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 지금 트랜잭션이 커밋된 뒤에 할 일을 등록한다 (WD-01). SSE 전송에 쓴다.
 * 커밋 전에 보내면 롤백돼도 알림이 브라우저에 가 버리고, 브라우저가 곧바로 목록을 다시 읽으면 아직 행이 보이지 않을 수 있다.
 * 커밋 뒤 콜백은 별도 스레드 하나에서 실행한다. 콜백은 호출한 요청의 DB 연결이 아직 반납되기 전에 불리므로, 그 안에서 새 연결을
 * 얻어 안 읽은 수를 세면 요청마다 연결 두 개를 쥐고 풀이 바닥날 수 있다(Codex 지적). 요청 스레드는 연결을 반납하고 바로 응답하며,
 * 느린 브라우저로의 쓰기도 요청 스레드를 붙잡지 않는다. 순서는 NotificationStream.refreshUnreadCount 의 회원별 잠금이 맞춘다.
 * 트랜잭션이 없으면 바로 실행한다(연결을 쥐고 있지 않다). 전송 실패는 로그만 남기고 호출한 쪽에는 번지지 않게 한다.
 */
final class AfterCommit {

	private static final Logger log = LoggerFactory.getLogger(AfterCommit.class);

	private static final ExecutorService PUSH = Executors.newSingleThreadExecutor(runnable -> {
		Thread thread = new Thread(runnable, "notification-sse-push");
		thread.setDaemon(true);
		return thread;
	});

	private AfterCommit() {
	}

	static void run(Runnable task) {
		if (!TransactionSynchronizationManager.isSynchronizationActive()) {
			safely(task);
			return;
		}
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCommit() {
				PUSH.execute(() -> safely(task));
			}
		});
	}

	private static void safely(Runnable task) {
		try {
			task.run();
		} catch (RuntimeException e) {
			log.warn("커밋 뒤 SSE 전송 실패", e);
		}
	}
}
