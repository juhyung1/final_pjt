package com.ssafy.jobslab.domain.share.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;
import org.springframework.security.web.header.writers.StaticHeadersWriter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

/**
 * JL15 멘토 공유 공개 조회(GET /api/shared/{token}) 전용 보안 체인.
 * <p>
 * 왜 따로 두나: 메인 체인(SecurityConfig)은 CSRF 를 .spa() 로 설정하고, 그 처리기는 모든 요청에서 XSRF-TOKEN 쿠키를 만든다.
 * 그러면 링크 하나로 읽기만 하는 비회원 응답에도 Set-Cookie 가 붙는다. 설계 2.6 은 "공개 조회는 세션·쿠키를 만들지 않는다"이다.
 * 이 체인은 이 한 경로(GET, 한 단계 경로)만 맡고, 세션·CSRF·요청 캐시를 쓰지 않고(stateless), 응답 헤더를 고정한다.
 * - Cache-Control: no-store (프록시·브라우저에 남기지 않는다)
 * - X-Robots-Tag: noindex (검색 엔진 색인 금지)
 * - Referrer-Policy: no-referrer (링크 주소가 다른 사이트로 새지 않게)
 * 다른 메서드(POST·PATCH·DELETE)나 다른 경로는 이 체인에 맞지 않아 메인 체인으로 가고 거기서 401·403 이다.
 * 접근 허용은 이 체인이 아니라 읽기 전용 컨트롤러 하나(SharedViewController)가 만든다.
 */
@Configuration
public class SharedLinkSecurityConfig {

	@Bean
	@Order(1)
	public SecurityFilterChain sharedLinkFilterChain(HttpSecurity http) {
		http
				.securityMatcher(PathPatternRequestMatcher.pathPattern(HttpMethod.GET, "/api/shared/*"))
				.formLogin(AbstractHttpConfigurer::disable)
				.httpBasic(AbstractHttpConfigurer::disable)
				.logout(AbstractHttpConfigurer::disable)
				.cors(Customizer.withDefaults())
				// 읽기(GET) 전용이라 CSRF 보호 대상이 아니다. 끄면 토큰 쿠키도 만들지 않는다.
				.csrf(AbstractHttpConfigurer::disable)
				.requestCache(AbstractHttpConfigurer::disable)
				.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
				.headers(headers -> headers
						.cacheControl(cache -> cache.disable())
						.addHeaderWriter(new StaticHeadersWriter("Cache-Control", "no-store"))
						.addHeaderWriter(new StaticHeadersWriter("X-Robots-Tag", "noindex"))
						.referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.NO_REFERRER)))
				.authorizeHttpRequests(auth -> auth.anyRequest().permitAll());
		return http.build();
	}

}
