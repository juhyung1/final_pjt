package com.ssafy.jobslab.domain.job;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import org.junit.jupiter.api.Test;
import org.springframework.boot.DefaultApplicationArguments;

import com.ssafy.jobslab.domain.job.service.CareerNetStartupSync;
import com.ssafy.jobslab.domain.job.service.CareerNetSyncService;

class CareerNetStartupSyncTest {

	@Test
	void 동기화_중_DB_오류가_나도_서버_시작을_막지_않는다() {
		CareerNetSyncService service = mock(CareerNetSyncService.class);
		given(service.sync()).willThrow(new IllegalStateException("DB 연결 실패"));

		assertThatCode(() -> new CareerNetStartupSync(service).run(new DefaultApplicationArguments()))
				.doesNotThrowAnyException();
	}

}
