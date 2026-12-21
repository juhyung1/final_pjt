package com.ssafy.jobslab.domain.notification.event;

/**
 * 운영자가 멘토 신청을 반려했다. MentorApplyService.reject 가 상태를 바꾼 뒤 발행한다.
 * 받는 사람은 신청한 userId 이고 reason 은 운영자가 적은 사유(없으면 null)다. 신청 한 건은 한 번만 반려되므로 알림도 신청당 하나다.
 */
public record MentorApplicationRejectedEvent(long userId, long applicationId, String reason) {
}
