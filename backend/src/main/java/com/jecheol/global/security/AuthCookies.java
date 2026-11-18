package com.jecheol.global.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;

/**
 * 토큰 쿠키 쓰기·지우기·읽기. JS에서 못 읽게 HttpOnly, SameSite=Lax.
 * - access_token: path=/api (모든 API 요청에 실림)
 * - refresh_token: path=/api/auth (재발급·로그아웃 요청에만 실림)
 */
@Component
public class AuthCookies {

    public static final String ACCESS_COOKIE = "access_token";
    public static final String REFRESH_COOKIE = "refresh_token";
    private static final String ACCESS_PATH = "/api";
    private static final String REFRESH_PATH = "/api/auth";

    private final JwtProvider jwtProvider;
    private final boolean secure;

    public AuthCookies(JwtProvider jwtProvider, @Value("${app.cookie.secure:false}") boolean secure) {
        this.jwtProvider = jwtProvider;
        this.secure = secure;
    }

    /** 로그인·재발급 성공 시 두 토큰을 새로 발급해 쿠키로 내려준다. */
    public void issue(HttpServletResponse res, long userId, String role, int tokenVersion) {
        add(res, cookie(ACCESS_COOKIE, jwtProvider.createAccessToken(userId, role, tokenVersion), ACCESS_PATH,
                jwtProvider.accessTtl()));
        add(res, cookie(REFRESH_COOKIE, jwtProvider.createRefreshToken(userId, tokenVersion), REFRESH_PATH,
                jwtProvider.refreshTtl()));
    }

    public void clear(HttpServletResponse res) {
        add(res, cookie(ACCESS_COOKIE, "", ACCESS_PATH, Duration.ZERO));
        add(res, cookie(REFRESH_COOKIE, "", REFRESH_PATH, Duration.ZERO));
    }

    public static Optional<String> read(HttpServletRequest req, String name) {
        Cookie[] cookies = req.getCookies();
        if (cookies == null) {
            return Optional.empty();
        }
        return Arrays.stream(cookies)
                .filter(c -> name.equals(c.getName()))
                .map(Cookie::getValue)
                .filter(v -> v != null && !v.isBlank())
                .findFirst();
    }

    private ResponseCookie cookie(String name, String value, String path, Duration maxAge) {
        return ResponseCookie.from(name, value)
                .httpOnly(true)
                .secure(secure)
                .sameSite("Lax")
                .path(path)
                .maxAge(maxAge)
                .build();
    }

    private static void add(HttpServletResponse res, ResponseCookie cookie) {
        res.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
