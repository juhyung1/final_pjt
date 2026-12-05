package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import com.ssafy.jobslab.global.client.github.GithubOAuthProperties;

/**
 * JL16b: application.yml 의 ${GITHUB_CLIENT_ID:} 같은 세 줄이 환경 변수(.env 의 이름) 그대로 설정 객체에 이어지는지 본다.
 * 환경 변수 대신 같은 이름의 테스트 속성을 쓴다. yml 의 이름이 바뀌거나 빠지면 값이 비어 이 테스트가 실패한다.
 */
@SpringBootTest @ActiveProfiles("test")
@TestPropertySource(properties = { "GITHUB_CLIENT_ID=env-client-id", "GITHUB_CLIENT_SECRET=env-client-secret", "GITHUB_REDIRECT_URI=http://localhost:9/cb" })
class GithubOAuthBindingTest {

    @Autowired GithubOAuthProperties properties;

    @Test void 환경_변수_이름_셋이_설정_객체의_세_값에_들어온다() {
        assertThat(properties.clientId()).isEqualTo("env-client-id");
        assertThat(properties.clientSecret()).isEqualTo("env-client-secret");
        assertThat(properties.redirectUri()).isEqualTo("http://localhost:9/cb");
        assertThat(properties.isConfigured()).isTrue();
    }

}
