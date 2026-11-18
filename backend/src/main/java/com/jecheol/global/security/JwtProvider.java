package com.jecheol.global.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.Optional;

/**
 * Access·Refresh JWT 발급과 검증 (프로젝트 문서 '인증-설계-JWT').
 * - sub = userId, ver = users.token_version, typ = access | refresh, role = MEMBER | ADMIN(access만)
 * - ver 가 DB 값과 다르면 무효 → 로그아웃·탈퇴·비밀번호 변경 즉시 반영
 */
@Component
public class JwtProvider {

    public static final String ACCESS = "access";
    public static final String REFRESH = "refresh";

    private final SecretKey key;
    private final Duration accessTtl;
    private final Duration refreshTtl;

    public JwtProvider(@Value("${app.jwt.secret}") String secret,
                       @Value("${app.jwt.access-ttl-minutes}") long accessMinutes,
                       @Value("${app.jwt.refresh-ttl-days}") long refreshDays) {
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < 32) {
            throw new IllegalStateException("app.jwt.secret(JWT_SECRET)은 32바이트 이상이어야 합니다.");
        }
        this.key = Keys.hmacShaKeyFor(bytes);
        this.accessTtl = Duration.ofMinutes(accessMinutes);
        this.refreshTtl = Duration.ofDays(refreshDays);
    }

    public String createAccessToken(long userId, String role, int tokenVersion) {
        return build(userId, tokenVersion, ACCESS, role, accessTtl);
    }

    public String createRefreshToken(long userId, int tokenVersion) {
        return build(userId, tokenVersion, REFRESH, null, refreshTtl);
    }

    /** 서명·만료·종류가 맞으면 내용, 아니면 empty (예외를 던지지 않는다). */
    public Optional<TokenClaims> parse(String token, String expectedType) {
        if (token == null || token.isBlank()) {
            return Optional.empty();
        }
        try {
            Claims c = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
            if (!expectedType.equals(c.get("typ", String.class))) {
                return Optional.empty();
            }
            Integer ver = c.get("ver", Integer.class);
            if (ver == null || c.getSubject() == null) {
                return Optional.empty();
            }
            return Optional.of(new TokenClaims(Long.parseLong(c.getSubject()), ver));
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    public Duration accessTtl() {
        return accessTtl;
    }

    public Duration refreshTtl() {
        return refreshTtl;
    }

    private String build(long userId, int tokenVersion, String type, String role, Duration ttl) {
        Instant now = Instant.now();
        var builder = Jwts.builder()
                .subject(String.valueOf(userId))
                .claim("ver", tokenVersion)
                .claim("typ", type)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plus(ttl)));
        if (role != null) {
            builder.claim("role", role);
        }
        return builder.signWith(key).compact();
    }

    public record TokenClaims(long userId, int tokenVersion) {
    }
}
