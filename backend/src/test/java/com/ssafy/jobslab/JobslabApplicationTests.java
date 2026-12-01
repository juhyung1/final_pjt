package com.ssafy.jobslab;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** DB 없이 컨텍스트가 뜨는지 확인한다. test 프로필은 DataSource·MyBatis 자동 설정을 끈다. */
@SpringBootTest
@ActiveProfiles("test")
class JobslabApplicationTests {

	@Test
	void contextLoads() {
	}

}
