package com.ssafy.jobslab.global.auth;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.error.ApiException;

/**
 * 로그인한 사용자의 users.id 를 꺼낸다. 회원 전용 API 는 이 한 곳만 거친다.
 * <p>
 * 인증 이름을 login_id 로 조회해 비활성화된 계정도 요청마다 차단한다.
 */
@Component
public class CurrentUser {

	private final CurrentUserMapper currentUserMapper;

	public CurrentUser(CurrentUserMapper currentUserMapper) {
		this.currentUserMapper = currentUserMapper;
	}

	public long requireId(Authentication authentication) {
		if (authentication == null || !authentication.isAuthenticated()) {
			throw unauthorized();
		}
		return currentUserMapper.findActiveUserId(authentication.getName()).orElseThrow(CurrentUser::unauthorized);
	}

	private static ApiException unauthorized() {
		return new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.");
	}

}
