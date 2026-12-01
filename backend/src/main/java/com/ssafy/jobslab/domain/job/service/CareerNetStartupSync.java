package com.ssafy.jobslab.domain.job.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.stereotype.Component;

/**
 * {@code app.careernet.sync-on-startup=true} 일 때만 서버가 뜰 때 커리어넷 동기화를 한 번 한다.
 * 기본값은 false 다. 테스트와 CI, 키 없는 팀원 PC에서는 외부 호출을 하지 않는다.
 * 동기화가 실패해도(DB 연결 실패 등) 서버는 계속 뜬다. ApplicationRunner 예외는 서버 시작을 멈추기 때문에 여기서 막는다.
 */
@Component
@ConditionalOnBooleanProperty("app.careernet.sync-on-startup")
public class CareerNetStartupSync implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(CareerNetStartupSync.class);

	private final CareerNetSyncService syncService;

	public CareerNetStartupSync(CareerNetSyncService syncService) {
		this.syncService = syncService;
	}

	@Override
	public void run(ApplicationArguments args) {
		try {
			syncService.sync();
		} catch (RuntimeException e) {
			// 커리어넷 호출 예외는 서비스에서 이미 처리한다. 여기 오는 것은 DB 오류 같은 것이라 키가 들어 있지 않다.
			log.error("커리어넷 동기화 중 오류가 나서 건너뜁니다. 서버는 계속 뜹니다.", e);
		}
	}

}
