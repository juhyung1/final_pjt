package com.ssafy.jobslab.global.config;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import tools.jackson.databind.ObjectMapper;

import com.ssafy.jobslab.global.error.ErrorResponse;

/**
 * 세션 인증 + 쿠키 CSRF 설정이다.
 * 로그인에 성공하면 응답 쿠키 JSESSIONID로 세션을 유지하고,
 * 변경 요청(POST·PUT·PATCH·DELETE)은 쿠키 XSRF-TOKEN 값을 헤더 X-XSRF-TOKEN에 실어 보낸다.
 */
@Configuration
public class SecurityConfig {
	@Bean
	public PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder();
	}

	private static final String[] SWAGGER_PATHS = { "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs", "/v3/api-docs/**" };

	@Bean
	public SecurityFilterChain securityFilterChain(HttpSecurity http, ObjectMapper objectMapper) {
		http
				.formLogin(AbstractHttpConfigurer::disable)
				.httpBasic(AbstractHttpConfigurer::disable)
				.logout(logout -> logout
						.logoutUrl("/api/auth/logout")
						.logoutSuccessHandler((request, response, authentication) -> response.setStatus(HttpStatus.NO_CONTENT.value()))
						.deleteCookies("JSESSIONID"))
				.cors(Customizer.withDefaults())
				// SPA용 CSRF: 쿠키(XSRF-TOKEN)를 JS가 읽을 수 있게 두고, 헤더(X-XSRF-TOKEN)로 돌려받는다.
				.csrf(csrf -> csrf
						.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse())
						.spa())
				.exceptionHandling(ex -> ex
						.authenticationEntryPoint(authenticationEntryPoint(objectMapper))
						.accessDeniedHandler(accessDeniedHandler(objectMapper)))
				.authorizeHttpRequests(auth -> auth
						.requestMatchers("/error").permitAll()
						.requestMatchers(SWAGGER_PATHS).permitAll()
						.requestMatchers(HttpMethod.GET, "/api/auth/csrf", "/api/auth/me").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/users").permitAll()
						.requestMatchers(HttpMethod.GET, "/api/users/check-login-id").permitAll()
						.requestMatchers("/api/health").permitAll()
						// 직무 상세는 공개지만 기준선 대비 내 기록은 회원만 (화면설계서 S-18)
						.requestMatchers(HttpMethod.GET, "/api/job-roles/*/baseline").authenticated()
						.requestMatchers(HttpMethod.GET, "/api/job-roles/**", "/api/postings/**", "/api/posts/**").permitAll()
						.requestMatchers("/api/admin/**").hasRole("ADMIN")
						.requestMatchers("/api/**").authenticated()
						.anyRequest().denyAll());
		return http.build();
	}

	@Bean
	public CorsConfigurationSource corsConfigurationSource() {
		CorsConfiguration config = new CorsConfiguration();
		config.setAllowedOrigins(List.of("http://localhost:5173", "http://127.0.0.1:5173"));
		config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
		config.setAllowedHeaders(List.of("Content-Type", "Accept", "X-XSRF-TOKEN", "Idempotency-Key"));
		config.setExposedHeaders(List.of("Location"));
		config.setAllowCredentials(true);
		config.setMaxAge(3600L);
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", config);
		return source;
	}

	private AuthenticationEntryPoint authenticationEntryPoint(ObjectMapper objectMapper) {
		return (request, response, authException) -> writeError(objectMapper, response, HttpStatus.UNAUTHORIZED,
				ErrorResponse.of("UNAUTHORIZED", "로그인이 필요해요."));
	}

	private AccessDeniedHandler accessDeniedHandler(ObjectMapper objectMapper) {
		return (HttpServletRequest request, HttpServletResponse response, org.springframework.security.access.AccessDeniedException e) ->
				writeError(objectMapper, response, HttpStatus.FORBIDDEN,
						ErrorResponse.of("FORBIDDEN", "이 요청을 할 권한이 없어요."));
	}

	private void writeError(ObjectMapper objectMapper, HttpServletResponse response, HttpStatus status, ErrorResponse body)
			throws IOException {
		response.setStatus(status.value());
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		response.getWriter().write(objectMapper.writeValueAsString(body));
	}

}
