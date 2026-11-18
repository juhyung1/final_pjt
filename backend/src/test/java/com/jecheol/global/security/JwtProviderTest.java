package com.jecheol.global.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class JwtProviderTest {

    private final JwtProvider jwt = new JwtProvider("test-secret-test-secret-test-secret-123456", 30, 7);

    @Test
    void access_토큰을_만들고_읽는다() {
        String token = jwt.createAccessToken(7L, "MEMBER", 3);

        assertThat(jwt.parse(token, JwtProvider.ACCESS))
                .hasValueSatisfying(c -> {
                    assertThat(c.userId()).isEqualTo(7L);
                    assertThat(c.tokenVersion()).isEqualTo(3);
                });
    }

    @Test
    void 종류가_다르면_무효() {
        String refresh = jwt.createRefreshToken(7L, 0);

        assertThat(jwt.parse(refresh, JwtProvider.ACCESS)).isEmpty();
        assertThat(jwt.parse(refresh, JwtProvider.REFRESH)).isPresent();
    }

    @Test
    void 위조되거나_다른_키로_서명된_토큰은_무효() {
        String token = jwt.createAccessToken(7L, "MEMBER", 0);
        JwtProvider other = new JwtProvider("another-secret-another-secret-another-1234", 30, 7);

        assertThat(other.parse(token, JwtProvider.ACCESS)).isEmpty();
        assertThat(jwt.parse(token + "x", JwtProvider.ACCESS)).isEmpty();
        assertThat(jwt.parse("", JwtProvider.ACCESS)).isEmpty();
        assertThat(jwt.parse(null, JwtProvider.ACCESS)).isEmpty();
    }

    @Test
    void 만료된_토큰은_무효() {
        JwtProvider expired = new JwtProvider("test-secret-test-secret-test-secret-123456", -1, 7);

        assertThat(expired.parse(expired.createAccessToken(7L, "MEMBER", 0), JwtProvider.ACCESS)).isEmpty();
    }
}
