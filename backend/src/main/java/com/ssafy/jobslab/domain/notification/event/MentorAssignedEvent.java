package com.ssafy.jobslab.domain.notification.event;

/**
 * 운영자가 회원을 멘토로 지정했다(USER → MENTOR). AdminUserService.changeRole 이 역할을 바꾼 뒤 발행한다.
 * 받는 사람은 멘토가 된 userId 이고, 대상은 USER userId(내 프로필)다. 행위자는 없다(시스템 알림).
 * occurredAtMillis 는 발행한 시각이다. 알림의 중복 방지 키에 들어가, 해제 뒤 다시 지정해도 그때마다 알림이 간다.
 */
public record MentorAssignedEvent(long userId, long occurredAtMillis) {

	public MentorAssignedEvent(long userId) {
		this(userId, System.currentTimeMillis());
	}
}
