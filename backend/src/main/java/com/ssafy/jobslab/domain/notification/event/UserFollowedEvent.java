package com.ssafy.jobslab.domain.notification.event;

/**
 * 누군가 팔로우했다. FollowController.follow 가 팔로우를 저장한 뒤 발행한다.
 * 받는 사람은 팔로우 당한 followeeId, 대상은 USER followerId(팔로우한 사람의 프로필), 행위자는 followerId 다.
 */
public record UserFollowedEvent(long followerId, long followeeId) {
}
