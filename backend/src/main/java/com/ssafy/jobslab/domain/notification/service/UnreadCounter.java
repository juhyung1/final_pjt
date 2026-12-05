package com.ssafy.jobslab.domain.notification.service;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;

/**
 * 안 읽은 알림 수를 "지금 이 순간" 새 트랜잭션·새 연결로 센다 (WD-01).
 * 커밋 뒤 콜백(AfterCommit)은 방금 커밋한 트랜잭션의 연결에 아직 묶여 있고, MySQL 기본(REPEATABLE READ)에서는
 * 그 연결의 첫 읽기(예: 알림 한 건 조회)가 스냅샷을 잡아 이후 세기가 옛 값을 볼 수 있다(Codex 지적).
 * REQUIRES_NEW + READ_COMMITTED 로 세면 호출한 쪽의 연결·스냅샷과 상관없이 항상 가장 최근에 커밋된 값을 읽는다.
 * 같은 클래스 안에서 부르면 프록시를 안 거치므로 반드시 다른 빈(NotificationService·NotificationQueryService)에서 부른다.
 */
@Component
public class UnreadCounter {

	private final NotificationMapper mapper;

	public UnreadCounter(NotificationMapper mapper) {
		this.mapper = mapper;
	}

	@Transactional(propagation = Propagation.REQUIRES_NEW, isolation = Isolation.READ_COMMITTED, readOnly = true)
	public int count(long userId) {
		return mapper.countUnread(userId);
	}
}
