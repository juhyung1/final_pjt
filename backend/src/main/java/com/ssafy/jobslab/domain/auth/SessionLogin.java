package com.ssafy.jobslab.domain.auth;

import java.util.List;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.jdbc.core.JdbcTemplate;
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
 * 로그인할 때의 비밀번호 버전도 적는다. 비밀번호가 바뀌어 버전이 달라진 세션은 SecurityConfig 가 끊는다.
 */
@Component
public class SessionLogin {
	private static final String PASSWORD_VERSION = "auth.passwordVersion";

	private final HttpSessionSecurityContextRepository contexts = new HttpSessionSecurityContextRepository();
	private final JdbcTemplate db;

	public SessionLogin(JdbcTemplate db) {
		this.db = db;
	}

	/** 비밀번호를 거치지 않는 로그인(구글). 비밀번호 버전은 DB 에서 읽는다. */
	public void establish(AuthController.UserResponse user, HttpServletRequest request, HttpServletResponse response) {
		establish(user, db.queryForObject("SELECT password_version FROM users WHERE id = ?", Integer.class, user.id()),
				request, response);
	}

	/** passwordVersion 은 비밀번호를 확인할 때 함께 읽은 값이어야 한다(그 사이에 바뀌면 이 세션은 곧 끊긴다). */
	public void establish(AuthController.UserResponse user, int passwordVersion, HttpServletRequest request,
			HttpServletResponse response) {
		Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(user, null,
				List.of(new SimpleGrantedAuthority("ROLE_" + user.role())));
		new ChangeSessionIdAuthenticationStrategy().onAuthentication(authentication, request, response);
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(authentication);
		SecurityContextHolder.setContext(context);
		contexts.saveContext(context, request, response);
		request.getSession().setAttribute(PASSWORD_VERSION, passwordVersion);
		CookieCsrfTokenRepository.withHttpOnlyFalse().saveToken(null, request, response);
	}

	/** 비밀번호를 바꾼 지금 기기는 로그인을 이어 간다(세션 번호는 새로 만든다). */
	public void keep(HttpServletRequest request, int passwordVersion) {
		if (request.getSession(false) == null) return;
		request.changeSessionId();
		request.getSession().setAttribute(PASSWORD_VERSION, passwordVersion);
	}

	/** 세션에 적힌 비밀번호 버전. 적기 전에 만든 세션은 0(기본값)이다. */
	public static int passwordVersion(HttpSession session) {
		return session != null && session.getAttribute(PASSWORD_VERSION) instanceof Integer version ? version : 0;
	}
}
