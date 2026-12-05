package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import com.ssafy.jobslab.domain.github.service.GithubOAuthService.PendingState;
import com.ssafy.jobslab.global.client.github.GithubOAuthProperties;

/**
 * JL16b 설정 값: 어느 하나라도 비면 "준비 안 됨"이고, 비밀은 문자열로 찍어도 보이지 않으며, 환경 변수 이름 셋이
 * .env.example 에 적혀 있다. 이름이 application.yml 을 거쳐 설정 객체에 들어오는지는 GithubOAuthBindingTest 가 본다.
 */
class GithubOAuthPropertiesTest {

    static GithubOAuthProperties props(String id, String secret, String redirect) {
        return new GithubOAuthProperties(id, secret, redirect, null, null, null, null);
    }

    @Test void 셋이_모두_채워져야_준비된_것이다() {
        assertThat(props("id", "secret", "http://localhost:5173/api/github/callback").isConfigured()).isTrue();
    }

    @Test void 하나라도_비거나_공백이거나_null이면_준비_안_됨() {
        assertThat(props("", "secret", "http://x/cb").isConfigured()).isFalse();
        assertThat(props("id", "", "http://x/cb").isConfigured()).isFalse();
        assertThat(props("id", "secret", "").isConfigured()).isFalse();
        assertThat(props("  ", "secret", "http://x/cb").isConfigured()).isFalse();
        assertThat(props("id", "\t", "http://x/cb").isConfigured()).isFalse();
        assertThat(props("id", "secret", "   ").isConfigured()).isFalse();
        assertThat(props(null, null, null).isConfigured()).isFalse();
    }

    @Test void 값의_앞뒤_공백은_지운다() {
        GithubOAuthProperties p = props("  id ", " secret\n", " http://x/cb ");
        assertThat(p.clientId()).isEqualTo("id");
        assertThat(p.clientSecret()).isEqualTo("secret");
        assertThat(p.redirectUri()).isEqualTo("http://x/cb");
    }

    @Test void 기본_주소와_제한_시간은_GitHub_공식_주소와_3초다() {
        GithubOAuthProperties p = props("id", "secret", "http://x/cb");
        assertThat(p.oauthBaseUrl()).isEqualTo("https://github.com");
        assertThat(p.apiBaseUrl()).isEqualTo("https://api.github.com");
        assertThat(p.connectTimeoutMs()).isEqualTo(3000);
        assertThat(p.readTimeoutMs()).isEqualTo(3000);
    }

    @Test void 문자열로_찍어도_비밀과_ID는_나오지_않는다() {
        String text = props("the-client-id-value", "the-client-secret-value", "http://x/cb").toString();
        assertThat(text).doesNotContain("the-client-secret-value").doesNotContain("the-client-id-value");
    }

    @Test void 세션에_둔_상태_값은_문자열로_찍어도_나오지_않는다() {
        assertThat(new PendingState("the-state-value", 7L, 1L).toString()).doesNotContain("the-state-value");
    }

    @Test void 환경_변수_이름_셋이_env_예시에_이름으로_적혀_있다() throws IOException {
        // 작업 폴더가 backend/ 라서 루트 파일을 ../ 로 읽는다. 값이 아니라 이름 줄만 본다.
        String example = Files.readString(Path.of("..", ".env.example"), StandardCharsets.UTF_8);
        assertThat(example).containsPattern("(?m)^GITHUB_CLIENT_ID=\\s*$").containsPattern("(?m)^GITHUB_CLIENT_SECRET=\\s*$")
                .containsPattern("(?m)^GITHUB_REDIRECT_URI=http://localhost:5173/api/github/callback\\s*$");
    }

}
