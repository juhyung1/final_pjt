package com.ssafy.jobslab.domain.notification.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.notification.NotificationMessages;
import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.TargetType;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationInsert;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;

/**
 * 알림 한 건을 저장한다 (WD-01). 이벤트 리스너와 (다음 PR 의) 마감 스케줄러가 부른다.
 */
@Service
public class NotificationService {

	private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

	private final NotificationMapper mapper;
	private final NotificationStream stream;

	public NotificationService(NotificationMapper mapper, NotificationStream stream) {
		this.mapper = mapper;
		this.stream = stream;
	}

	/**
	 * 알림을 저장한다. 저장했으면 true, 건너뛰었으면 false 다.
	 * 건너뛰는 경우: 내가 나에게(actor 가 받는 사람) / 받는 사람이 없거나 탈퇴 / 같은 dedupeKey 가 이미 있음.
	 */
	// AFTER_COMMIT 리스너에서 불린다. 이때 원래 트랜잭션은 이미 커밋됐지만 그 동기화(synchronization)는
	// 아직 스레드에 묶여 있어서, REQUIRED 로 두면 이미 끝난 트랜잭션에 합류해 insert 가 끝내 커밋되지 않는다.
	// 그래서 새 트랜잭션을 연다.
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean create(long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId, String dedupeKey) {
		if (actorId != null && actorId == recipientId) {
			return false;
		}
		// 잠금 읽기는 가장 최근에 커밋된 status 를 본다. 탈퇴(WithdrawalService)와 같은 순서(users 행을 먼저 잠금)라서
		// 탈퇴 중인 사람에게 알림이 들어가지 않는다. 탈퇴가 먼저면 빈 값, 알림이 먼저면 탈퇴가 이 알림 행까지 지운다.
		if (mapper.lockActiveUser(recipientId).isEmpty()) {
			return false;
		}
		try {
			NotificationInsert row = new NotificationInsert(recipientId, type.name(), targetType.name(), targetId, actorId,
					NotificationMessages.of(type), dedupeKey);
			mapper.insert(row);
			pushAfterCommit(recipientId, row.getId());
			return true;
		} catch (DuplicateKeyException e) {
			// dedupe_key UNIQUE 위반 = 이미 보낸 알림. 스케줄러가 다시 돌아도 중복이 생기지 않게(멱등) 조용히 건너뛴다.
			return false;
		}
	}

	/**
	 * 받는 사람의 열린 SSE 연결에 새 알림과 안 읽은 수를 보낸다. 이 트랜잭션이 커밋된 뒤에 보낸다(롤백되면 보내지 않는다).
	 * 알림 한 건은 커밋 전, 같은 트랜잭션 안에서 읽어 둔다. 안 읽은 수는 커밋 뒤에 세어 보낸다:
	 * 커밋 전에 세면 다른 트랜잭션의 읽음 처리·새 알림을 못 봐서 어긋날 수 있다(Codex 지적, NotificationStream.refreshUnreadCount).
	 * 연결이 없으면 읽지도 않는다. 실패해도 이미 저장한 알림은 그대로다(AfterCommit 이 로그만 남긴다).
	 */
	private void pushAfterCommit(long recipientId, Long notificationId) {
		if (notificationId == null || !stream.hasConnections(recipientId)) {
			return;
		}
		try {
			mapper.findItem(recipientId, notificationId).ifPresent(item -> AfterCommit.run(() -> {
				stream.sendNotification(recipientId, item);
				stream.refreshUnreadCount(recipientId, () -> mapper.countUnread(recipientId));
			}));
		} catch (RuntimeException e) {
			// 실시간 전송 준비가 실패해도 알림 저장은 되돌리지 않는다. 브라우저는 다음 연결·unread-count 로 맞춘다.
			log.warn("SSE 전송 준비 실패 recipient={} notification={}", recipientId, notificationId, e);
		}
	}
}
