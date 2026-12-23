package com.ssafy.jobslab.global.client.ai;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/** 대기열이 비어 있어도 AI 작업 4개가 함께 시작한다(core 가 2면 셋째부터 대기열에서 기다린다). */
class AiJobExecutorTest {

	@Test
	void AI_작업은_동시에_네_개까지_돈다() throws Exception {
		AiProperties properties = new AiProperties("k", "http://x", "m", null, null, null, null, null, null, null);
		ThreadPoolTaskExecutor executor = (ThreadPoolTaskExecutor) new AiConfig().aiJobExecutor(properties);
		CountDownLatch started = new CountDownLatch(4);
		CountDownLatch release = new CountDownLatch(1);
		try {
			for (int i = 0; i < 4; i++) {
				executor.execute(() -> {
					started.countDown();
					try {
						release.await();
					} catch (InterruptedException e) {
						Thread.currentThread().interrupt();
					}
				});
			}
			assertThat(started.await(5, TimeUnit.SECONDS)).isTrue();
		} finally {
			release.countDown();
			executor.shutdown();
		}
	}
}
