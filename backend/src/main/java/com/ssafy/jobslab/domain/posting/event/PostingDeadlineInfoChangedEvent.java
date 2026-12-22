package com.ssafy.jobslab.domain.posting.event;

import java.time.LocalDate;

/**
 * 운영자가 공고의 마감일·제목·회사를 바꿨다(WT-07). 커밋 뒤에 관심 공고의 자동 마감 일정을 맞추는 데 쓴다.
 * 새 값은 싣지 않는다(받는 쪽이 지금 값을 읽는다). oldExpiresAt 은 고치기 전 마감일이고 상시 채용이었으면 null 이다.
 */
public record PostingDeadlineInfoChangedEvent(long postingId, LocalDate oldExpiresAt) {
}
