package com.ssafy.jobslab.global.auth;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.global.error.ApiException;

/**
 * 로그인한 사용자의 users.id 를 꺼낸다. 회원 전용 API 는 이 한 곳만 거친다.
 * <p>
 * 지금은 로그인 API(PR #15)가 master 에 없어서 {@code authentication.getName()} 을 login_id 로 보고 찾는다.
 * PR #15 가 들어오면 principal({@code UserResponse}) 의 id 를 쓰도록 이 메서드 본문만 바꾼다.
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
