package com.ssafy.jobslab.domain.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DeadlockLoserDataAccessException;

/** 결과 저장 트랜잭션의 잠금 실패 재시도 (W1-16 MySQL 점검에서 동시 추출 교착 상태 발견). H2 로는 교착 상태를 만들 수 없어 따로 본다. */
class AiJobRunnerRetryTest {

	@Test
	void 교착_상태로_지면_다시_실행해_성공한다() {
		AtomicInteger runs = new AtomicInteger();
		List<Integer> retries = new ArrayList<>();
		AiJobRunner.retryOnLockFailure(() -> {
			if (runs.incrementAndGet() < 3) throw new DeadlockLoserDataAccessException("deadlock", null);
		}, retries::add);
		assertThat(runs).hasValue(3);
		assertThat(retries).containsExactly(1, 2);
	}

	@Test
	void 끝까지_잠금_실패면_마지막_예외를_던진다() {
		AtomicInteger runs = new AtomicInteger();
		assertThatThrownBy(() -> AiJobRunner.retryOnLockFailure(() -> {
			runs.incrementAndGet();
			throw new CannotAcquireLockException("lock wait timeout");
		}, attempt -> { })).isInstanceOf(CannotAcquireLockException.class);
		assertThat(runs).hasValue(AiJobRunner.MAX_SAVE_ATTEMPTS);
	}

	@Test
	void 잠금_실패가_아니면_다시_실행하지_않는다() {
		AtomicInteger runs = new AtomicInteger();
		assertThatThrownBy(() -> AiJobRunner.retryOnLockFailure(() -> {
			runs.incrementAndGet();
			throw new DataIntegrityViolationException("fk");
		}, attempt -> { })).isInstanceOf(DataIntegrityViolationException.class);
		assertThat(runs).hasValue(1);
	}

}
