package com.ssafy.jobslab.domain.job;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import com.ssafy.jobslab.domain.job.mapper.JobRoleMapper;

/** 스키마와 사전 시드를 적용한 별도 MySQL에서만 실행한다. */
@EnabledIfEnvironmentVariable(named = "JOBSLAB_DB_INTEGRATION_TEST", matches = "true")
@SpringBootTest
class JobRoleMapperIntegrationTest {
    @Autowired
    JobRoleMapper mapper;

    @Test
    void 사전_시드의_직무를_조회한다() {
        var roles = mapper.findJobRoles(null);
        assertThat(roles).hasSize(4);
        assertThat(roles.getFirst().name()).isEqualTo("백엔드");
        assertThat(roles.getFirst().baselineType()).isEqualTo("POSTING");
    }
}
