package com.ssafy.jobslab.domain.notification.event;

/**
 * AI 작업이 끝났다. AiJobRunner 가 상태를 SUCCEEDED 또는 FAILED 로 바꾼 뒤 발행한다.
 * 받는 사람은 작업 주인(ai_job.owner_id), 대상은 AI_JOB jobId, 행위자는 없다(null). succeeded 로 알림 종류를 고른다.
 */
public record AiJobFinishedEvent(long jobId, boolean succeeded) {
}
