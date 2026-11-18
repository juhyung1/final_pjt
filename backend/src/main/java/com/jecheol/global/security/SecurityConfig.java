package com.jecheol.global.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.error.ErrorResponse;
import com.jecheol.member.mapper.MemberMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * 인증·인가 설정. 설계: docs/api-contract.md 1장, 프로젝트 문서 '인증-설계-JWT'.
 * - JwtProvider: access/refresh 발급·검증 (app.jwt.*)
 * - JwtAuthenticationFilter: access_token 쿠키 → users 조회(ACTIVE, token_version 일치) → SecurityContext
 * - 로그인·재발급·로그아웃: member.controller.AuthController
 */
@Configuration
public class SecurityConfig {

    private final ObjectMapper objectMapper;
    private final JwtProvider jwtProvider;
    private final MemberMapper memberMapper;

    public SecurityConfig(ObjectMapper objectMapper, JwtProvider jwtProvider, MemberMapper memberMapper) {
        this.objectMapper = objectMapper;
        this.jwtProvider = jwtProvider;
        this.memberMapper = memberMapper;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        // SPA는 쿠키 XSRF-TOKEN 값을 그대로 X-XSRF-TOKEN 헤더에 넣는다 → 평문 토큰 비교 핸들러 사용
        CsrfTokenRequestAttributeHandler csrfHandler = new CsrfTokenRequestAttributeHandler();
        csrfHandler.setCsrfRequestAttributeName(null);

        http
            .csrf(csrf -> csrf
                .csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
                .csrfTokenRequestHandler(csrfHandler))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .formLogin(f -> f.disable())
            .httpBasic(b -> b.disable())
            .logout(l -> l.disable())
            .addFilterBefore(new JwtAuthenticationFilter(jwtProvider, memberMapper),
                    UsernamePasswordAuthenticationFilter.class)
            .authorizeHttpRequests(auth -> auth
                // 문서·상태
                .requestMatchers("/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**", "/api/health").permitAll()
                // 인증
                .requestMatchers("/api/auth/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/users").permitAll()
                // 공개 조회
                .requestMatchers(HttpMethod.GET,
                        "/api/seasons", "/api/ingredients", "/api/ingredients/**",
                        "/api/recipes", "/api/recipes/**",
                        "/api/allergens",
                        "/api/members/**",
                        "/api/challenges", "/api/challenges/*", "/api/challenges/*/posts",
                        "/api/posts", "/api/posts/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/ai/recipe-search").permitAll()
                // 운영자
                .requestMatchers(HttpMethod.POST, "/api/challenges").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/challenges/*").hasRole("ADMIN")
                // 나머지는 로그인 필요
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll())
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> writeError(req, res, ErrorCode.UNAUTHENTICATED))
                .accessDeniedHandler((req, res, ex) -> writeError(req, res, ErrorCode.FORBIDDEN)));

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    private void writeError(HttpServletRequest req, HttpServletResponse res, ErrorCode code) throws IOException {
        res.setStatus(code.status().value());
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        res.setCharacterEncoding(StandardCharsets.UTF_8.name());
        objectMapper.writeValue(res.getWriter(), ErrorResponse.of(code, null, null, req.getRequestURI()));
    }
}
