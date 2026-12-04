package com.ssafy.jobslab.domain.notification.event;

/**
 * 새 팀원이 합류했다. TeamService.join 이 팀원을 추가한 뒤 발행한다.
 * 받는 사람은 합류한 본인을 뺀 그 팀의 모든 팀원, 대상은 TEAM teamId, 행위자는 joinedUserId 다.
 */
public record TeamJoinedEvent(long teamId, long joinedUserId) {
}
