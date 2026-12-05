package com.ssafy.jobslab.domain.notification.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * 지금 트랜잭션이 커밋된 뒤에 할 일을 등록한다 (WD-01). SSE 전송에 쓴다.
 * 커밋 전에 보내면 롤백돼도 알림이 브라우저에 가 버리고, 브라우저가 곧바로 목록을 다시 읽으면 아직 행이 보이지 않을 수 있다.
 * 트랜잭션이 없으면 바로 실행한다. 전송 실패는 로그만 남기고 호출한 쪽(이미 커밋된 저장·읽음 처리)에는 번지지 않게 한다.
 */
final class AfterCommit {

	private static final Logger log = LoggerFactory.getLogger(AfterCommit.class);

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
				safely(task);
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
