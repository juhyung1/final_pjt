package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.global.client.ai.AiProperties;

/**
 * 서버가 다시 시작되면 실행기(aiJobExecutor)에 있던 작업이 사라져 PENDING·RUNNING 으로 영원히 남는다.
 * 화면은 시간 초과로만 보이고, 같은 Idempotency-Key 를 쓰는 기능(자소서 등)은 멈춘 작업이 계속 돌아온다.
 * 그래서 서버가 뜰 때 남은 작업을 FAILED(AI_JOB_INTERRUPTED)로 바꾸고 실패 알림을 보낸다.
 * 사용자는 POST /api/ai-jobs/{id}/retry 로 다시 시도한다. 재시작 때 자동으로 다시 실행하지 않는다
 * (크레딧을 다시 쓰고, 키가 만료됐으면 어차피 실패한다).
 * <p>
 * 시점: {@link SmartInitializingSingleton} 은 모든 빈이 만들어진 뒤, 웹 서버가 요청을 받기 시작하기(컨텍스트 refresh 의 끝) 전에 돈다.
 * ApplicationReadyEvent 는 요청이 이미 들어올 수 있어 쓰지 않는다. 이 시점에는 이 프로세스가 만든 작업이 아직 없다.
 * AI_JOB_INTERRUPTED 는 서버 오류라 하루 한도에서 빠진다(AiJobService.QUOTA_EXEMPT_ERROR_CODES).
 */
@Component
public class AiJobRecovery implements SmartInitializingSingleton {

	/** FAILED 가 된 작업의 error.code. 화면 문구는 AiJobRunner.ERROR_MESSAGES. */
	public static final String ERROR_CODE = "AI_JOB_INTERRUPTED";

	private static final Logger log = LoggerFactory.getLogger(AiJobRecovery.class);

	private final AiJobMapper aiJobMapper;
	private final AiJobRunner runner;
	private final AiProperties properties;

	public AiJobRecovery(AiJobMapper aiJobMapper, AiJobRunner runner, AiProperties properties) {
		this.aiJobMapper = aiJobMapper;
		this.runner = runner;
		this.properties = properties;
	}

	@Override
	public void afterSingletonsInstantiated() {
		if (!properties.recoverOnStartup()) {
			return;
		}
		try {
			recover(aiJobMapper.findMaxJobId());
		} catch (RuntimeException e) {
			// 정리는 시연 안전장치라 DB 조회가 실패해도 서버가 뜨는 것은 막지 않는다
			log.warn("재시작 정리를 건너뛰었어요: {}", e.getClass().getSimpleName());
		}
	}

	/**
	 * id 가 maxId 이하인 PENDING·RUNNING 작업을 FAILED 로 바꾼다. 그 뒤에 만든 작업(id 가 더 큼)은 건드리지 않는다.
	 * 한 작업이 실패해도 서버가 뜨는 것을 막지 않는다.
	 *
	 * @return FAILED 로 바꾼 작업 id
	 */
	public List<Long> recover(long maxId) {
		List<Long> recovered = new ArrayList<>();
		for (String from : List.of("PENDING", "RUNNING")) {
			for (long id : aiJobMapper.findJobIdsByStatusUpTo(from, maxId)) {
				try {
					runner.failFrom(id, from, null, null, ERROR_CODE);
					recovered.add(id);
				} catch (RuntimeException e) {
					log.warn("ai_job={} 재시작 정리 실패: {}", id, e.getClass().getSimpleName());
				}
			}
		}
		log.info("재시작 정리: 멈춘 AI 작업 {}건을 FAILED 로 바꿨어요 ids={}", recovered.size(), recovered);
		return recovered;
	}

}
