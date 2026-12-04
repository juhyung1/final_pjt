package com.ssafy.jobslab.domain.notification.event;

/**
 * 팀 피드백이 작성됐다. FeedbackService.create 가 피드백을 저장한 뒤 발행한다.
 * 받는 사람은 경험 주인(experience.user_id), 대상은 EXPERIENCE experienceId, 행위자는 authorId 다.
 */
public record FeedbackCreatedEvent(long feedbackId, long experienceId, long authorId) {
}
