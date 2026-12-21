package com.ssafy.jobslab.domain.notification.event;

/**
 * 운영자가 회원을 멘토로 지정했다(USER → MENTOR). AdminUserService.changeRole 이 역할을 바꾼 뒤 발행한다.
 * 받는 사람은 멘토가 된 userId 이고, 대상은 USER userId(내 프로필)다. 행위자는 없다(시스템 알림).
 */
public record MentorAssignedEvent(long userId) {
}
