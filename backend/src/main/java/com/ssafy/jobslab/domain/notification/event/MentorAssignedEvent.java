package com.ssafy.jobslab.domain.notification.event;

import java.util.UUID;

/**
 * 운영자가 회원을 멘토로 지정했다(USER → MENTOR). AdminUserService.changeRole 이 역할을 바꾼 뒤 발행한다.
 * 받는 사람은 멘토가 된 userId 이고, 대상은 USER userId(내 프로필)다. 행위자는 없다(시스템 알림).
 * eventId 는 이벤트마다 다른 값이다. 알림의 중복 방지 키에 들어가, 해제 뒤 다시 지정해도 그때마다 알림이 간다.
 * 발행 시각은 쓰지 않는다(같은 1/1000초에 두 번 발행되면 뒤의 알림이 중복으로 버려진다).
 */
public record MentorAssignedEvent(long userId, String eventId) {

	public MentorAssignedEvent(long userId) {
		this(userId, UUID.randomUUID().toString());
	}
}
