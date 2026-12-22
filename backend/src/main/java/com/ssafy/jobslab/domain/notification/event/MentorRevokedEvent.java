package com.ssafy.jobslab.domain.notification.event;

import java.util.UUID;

/**
 * 운영자가 멘토 역할을 해제했다(MENTOR → USER). AdminUserService.changeRole 이 역할을 바꾼 뒤 발행한다.
 * 받는 사람은 해제된 userId 한 명뿐이다. 행위자는 없다(시스템 알림). eventId 는 MentorAssignedEvent 와 같은 뜻이다.
 */
public record MentorRevokedEvent(long userId, String eventId) {

	public MentorRevokedEvent(long userId) {
		this(userId, UUID.randomUUID().toString());
	}
}
