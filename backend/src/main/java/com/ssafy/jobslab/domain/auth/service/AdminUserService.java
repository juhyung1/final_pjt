package com.ssafy.jobslab.domain.auth.service;

import java.util.Set;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.dto.AdminUserDtos.UserItem;
import com.ssafy.jobslab.domain.auth.mapper.AdminUserMapper;
import com.ssafy.jobslab.domain.notification.event.MentorAssignedEvent;
import com.ssafy.jobslab.domain.notification.event.MentorRevokedEvent;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * A-04 회원 권한 (W3-04). 운영자가 회원을 찾고 MENTOR 권한을 주거나 거둔다.
 * <p>
 * 역할 전환은 USER ↔ MENTOR 만 허용한다. ADMIN 은 이 API 로 주지도 거두지도 않는다
 * (권한 상승·운영자 없음 상태를 API 하나로 만들 수 없게). 요청자는 ADMIN 이므로 자기 자신 변경도 같은 규칙으로 막힌다.
 * <p>
 * 바뀐 역할은 다음 요청부터 반영된다. SecurityConfig 의 필터가 세션 사용자의 role 을 요청마다 DB 에서 다시 읽기 때문이다.
 */
@Service
@Transactional
public class AdminUserService {

	static final int MAX_PAGE_SIZE = 50;
	static final int MAX_KEYWORD_LENGTH = 50;
	static final Set<String> ASSIGNABLE_ROLES = Set.of("USER", "MENTOR");

	private final AdminUserMapper mapper;
	private final ApplicationEventPublisher events;

	public AdminUserService(AdminUserMapper mapper, ApplicationEventPublisher events) {
		this.mapper = mapper;
		this.events = events;
	}

	@Transactional(readOnly = true)
	public PageResponse<UserItem> list(String keyword, int page, int size) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw badRequest("INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		String trimmed = keyword == null ? "" : keyword.trim();
		if (trimmed.length() > MAX_KEYWORD_LENGTH) {
			throw badRequest("INVALID_KEYWORD", "검색어는 " + MAX_KEYWORD_LENGTH + "자 이하로 주세요.");
		}
		String like = trimmed.isEmpty() ? null : escapeLike(trimmed);
		return new PageResponse<>(mapper.findUsers(like, page * size, size), page, size, mapper.countUsers(like));
	}

	public UserItem changeRole(long id, String role) {
		if (role == null || !ASSIGNABLE_ROLES.contains(role)) {
			throw badRequest("INVALID_ROLE", "role 은 USER·MENTOR 중 하나로 주세요.");
		}
		UserItem user = mapper.lockUser(id)
				.orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요."));
		if ("ADMIN".equals(user.role())) {
			throw new ApiException(HttpStatus.CONFLICT, "ADMIN_ROLE_LOCKED", "운영자의 역할은 이 화면에서 바꿀 수 없어요.");
		}
		if (!role.equals(user.role())) {
			mapper.updateRole(id, role);
			if ("MENTOR".equals(role)) {
				events.publishEvent(new MentorAssignedEvent(id));
			} else if ("MENTOR".equals(user.role())) {
				// MENTOR → USER 만 해제 알림이다(ADMIN 은 위에서 막혔고 USER → USER 는 위 조건에서 걸러진다).
				events.publishEvent(new MentorRevokedEvent(id));
			}
		}
		return mapper.findUser(id).orElseThrow();
	}

	/** LIKE 패턴 문자(%, _)와 이스케이프 문자(!)를 글자 그대로 찾게 한다. 매퍼는 ESCAPE '!' 를 쓴다. */
	static String escapeLike(String value) {
		return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

}
