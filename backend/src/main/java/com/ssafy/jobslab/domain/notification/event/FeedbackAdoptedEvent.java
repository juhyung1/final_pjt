package com.ssafy.jobslab.domain.notification.event;

/**
 * 피드백이 채택됐다. FeedbackService.adopt 가 채택을 저장한 뒤 발행한다.
 * 받는 사람은 피드백 작성자(peer_feedback.author_id), 대상은 그 피드백의 경험(EXPERIENCE), 행위자는 adopterId 다.
 */
public record FeedbackAdoptedEvent(long feedbackId, long adopterId) {
}
