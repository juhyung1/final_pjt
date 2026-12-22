package com.ssafy.jobslab.domain.auth;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.stereotype.Component;

/**
 * 로그인 세션을 만든다. 비밀번호 로그인(AuthController.login)과 구글 로그인이 같은 순서를 쓴다:
 * 세션 번호를 바꾸고(세션 고정 공격 방지) → 인증 정보를 세션에 저장하고 → 새 CSRF 토큰을 내준다.
 */
@Component
public class SessionLogin {
	private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();

	public void establish(AuthController.UserResponse user, HttpServletRequest request, HttpServletResponse response) {
		Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(user, null,
				List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
		new ChangeSessionIdAuthenticationStrategy().onAuthentication(authentication, request, response);
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		SecurityContextHolder.setContext(context);
		contexts.saveContext(context, request, response);
		CookieCsrfTokenRepository.withHttpOnlyFalse().saveToken(null, request, response);
	}
}
