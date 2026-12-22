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
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import com.ssafy.jobslab.domain.auth.AuthController.UserResponse;
import com.ssafy.jobslab.domain.auth.SessionLogin;
import org.springframework.web.filter.OncePerRequestFilter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import tools.jackson.databind.ObjectMapper;

import com.ssafy.jobslab.domain.notification.service.NotificationStreamLogoutHandler;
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
	public SecurityFilterChain securityFilterChain(HttpSecurity http, ObjectMapper objectMapper, JdbcTemplate db, NotificationStreamLogoutHandler streamLogout) {
		http
				.formLogin(AbstractHttpConfigurer::disable)
				.httpBasic(AbstractHttpConfigurer::disable)
				.logout(logout -> logout
						.logoutUrl("/api/auth/logout")
						.addLogoutHandler(streamLogout)
						.logoutSuccessHandler((request, response, authentication) -> response.setStatus(HttpStatus.NO_CONTENT.value()))
						.deleteCookies("JSESSIONID"))
				.cors(Customizer.withDefaults())
				.addFilterBefore(new OncePerRequestFilter() {
					@Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
						var context = SecurityContextHolder.getContext();
						var auth = context.getAuthentication();
						if (auth != null && auth.getPrincipal() instanceof UserResponse user) {
							int sessionVersion = SessionLogin.passwordVersion(request.getSession(false));
							// 탈퇴했거나, 이 세션이 로그인한 뒤에 비밀번호가 바뀌었으면(password_version) 끊는다.
							var rows = db.query("SELECT login_id, nickname, role FROM users WHERE id=? AND status='ACTIVE' AND password_version=?", (rs, n) -> new UserResponse(user.id(), rs.getString(1), rs.getString(2), rs.getString(3)), user.id(), sessionVersion);
							if (rows.isEmpty()) {
								SecurityContextHolder.clearContext();
								var session = request.getSession(false);
								if (session != null) session.invalidate();
							} else {
								var current = rows.get(0);
								context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(current, null, List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + current.role()))));
							}
						}
						chain.doFilter(request, response);
					}
				}, CsrfFilter.class)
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
						// 가입 화면(이메일·구글)의 닉네임 중복 확인
						.requestMatchers(HttpMethod.POST, "/api/auth/nickname/check").permitAll()
						// 가입 이메일 인증과 비밀번호 찾기는 비회원이 쓴다(POST 는 CSRF 를 그대로 검사한다)
						.requestMatchers(HttpMethod.POST, "/api/auth/email/code", "/api/auth/email/verify").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/auth/password/forgot", "/api/auth/password/reset/check",
								"/api/auth/password/reset").permitAll()
						// 구글 로그인(12/21): 브라우저가 오가는 start·callback, 가입 화면의 pending·signup 은 비회원에게 연다(POST 는 CSRF 를 그대로 검사한다)
						.requestMatchers(HttpMethod.GET, "/api/auth/google/start", "/api/auth/google/callback", "/api/auth/google/pending").permitAll()
						.requestMatchers(HttpMethod.POST, "/api/auth/google/signup").permitAll()
						.requestMatchers("/api/health").permitAll()
						// 직무 상세는 공개지만 기준선 대비 내 기록은 회원만 (화면설계서 S-18)
						.requestMatchers(HttpMethod.GET, "/api/job-roles/*/baseline").authenticated()
						// 공고 공백 분석은 내 기록과 맞추므로 회원만. 공고 GET 공개 규칙보다 먼저 둔다
						// (전에는 공개 URL 안에서 컨트롤러가 401 을 줬다. 12/03 W0-08b 대조 뒤 기준선과 같은 방식으로 통일)
						.requestMatchers(HttpMethod.GET, "/api/postings/gap").authenticated()
						// 내 지원 상태(JL19)도 회원만. 공고 GET 공개 규칙보다 먼저 둔다 (PUT·DELETE 는 아래 /api/** 규칙이 받는다)
						.requestMatchers(HttpMethod.GET, "/api/postings/*/application", "/api/postings/live/*/application").authenticated()
						// 기술 검색은 공고 검색 필터라 비회원에게도 연다 (공고 검색이 공개)
						.requestMatchers(HttpMethod.GET, "/api/skills").permitAll()
						.requestMatchers(HttpMethod.GET, "/api/job-roles/**", "/api/postings/**", "/api/posts/**").permitAll()
						// JL15 멘토 공유 공개 조회. GET만, 한 단계 와일드카드. 다른 메서드는 아래 /api/** 규칙(401·403).
						.requestMatchers(HttpMethod.GET, "/api/shared/*").permitAll()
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
