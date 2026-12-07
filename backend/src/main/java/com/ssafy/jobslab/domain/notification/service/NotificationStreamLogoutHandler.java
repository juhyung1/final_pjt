package com.ssafy.jobslab.domain.notification.service;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.logout.LogoutHandler;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.auth.AuthController.UserResponse;

/**
 * 로그아웃하면 그 회원의 열린 알림 SSE 연결을 닫는다 (WD-01). SecurityConfig 의 logout 설정에 addLogoutHandler 로 붙인다.
 * 연결은 요청 인증을 열 때 한 번만 확인하므로, 닫지 않으면 로그아웃 뒤에도 알림이 계속 흘러간다.
 * 이미 만료된 세션으로 로그아웃하면 인증 정보가 없어 할 일이 없다.
 */
@Component
public class NotificationStreamLogoutHandler implements LogoutHandler {

	private final NotificationStream stream;

	public NotificationStreamLogoutHandler(NotificationStream stream) {
		this.stream = stream;
	}

	@Override
	public void logout(HttpServletRequest request, HttpServletResponse response, Authentication authentication) {
		if (authentication != null && authentication.getPrincipal() instanceof UserResponse user) {
			stream.close(user.id(), "LOGGED_OUT");
		}
	}
}
