package com.ssafy.jobslab.domain.notification.service;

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

	private final NotificationMapper mapper;
	private final NotificationStream stream;
	private final UnreadCounter unreadCounter;

	public NotificationService(NotificationMapper mapper, NotificationStream stream, UnreadCounter unreadCounter) {
		this.mapper = mapper;
		this.stream = stream;
		this.unreadCounter = unreadCounter;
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
		return create(recipientId, type, targetType, targetId, actorId, dedupeKey, NotificationMessages.of(type));
	}

	/** 문장을 직접 정해 저장한다(AI 작업 알림처럼 문장이 기능마다 다를 때). 나머지 규칙은 위와 같다. */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean create(long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId, String dedupeKey,
			String message) {
		if (actorId != null && actorId == recipientId) {
			return false;
		}
		// 잠금 읽기는 가장 최근에 커밋된 status 를 본다. 탈퇴(WithdrawalService)와 같은 순서(users 행을 먼저 잠금)라서
		// 탈퇴 중인 사람에게 알림이 들어가지 않는다. 탈퇴가 먼저면 빈 값, 알림이 먼저면 탈퇴가 이 알림 행까지 지운다.
		if (mapper.lockActiveUser(recipientId).isEmpty()) {
			return false;
		}
		return insert(recipientId, type, targetType, targetId, actorId, dedupeKey, message);
	}

	/**
	 * 같은 대상에 이미 안 읽은 같은 종류의 알림이 있으면 새로 만들지 않고 그 알림의 시각만 지금으로 갱신한다(없으면 새로 저장).
	 * AI 작업을 [다시 시도]할 때마다 같은 "실패했어요" 알림이 쌓이지 않게 한다. 읽은 알림은 건드리지 않으므로 읽은 뒤 또 실패하면 새로 간다.
	 * 저장했으면 true, 시각만 갱신했거나 건너뛰었으면 false 다. 건너뛰는 경우는 create 와 같다.
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean createOrRefreshUnread(long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId,
			String message) {
		if (actorId != null && actorId == recipientId) {
			return false;
		}
		// create 와 같은 순서(users 행을 먼저 잠금). 같은 사람의 알림 저장이 한 줄로 서므로 "있으면 갱신, 없으면 저장"이 겹치지 않는다.
		if (mapper.lockActiveUser(recipientId).isEmpty()) {
			return false;
		}
		if (mapper.refreshUnread(recipientId, type.name(), targetType.name(), targetId) > 0) {
			return false;
		}
		return insert(recipientId, type, targetType, targetId, actorId, null, message);
	}

	private boolean insert(long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId, String dedupeKey,
			String message) {
		try {
			NotificationInsert row = new NotificationInsert(recipientId, type.name(), targetType.name(), targetId, actorId,
					message, dedupeKey);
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
	 * 연결이 있는지, 알림 한 건, 안 읽은 수를 모두 커밋 뒤에 확인한다. 커밋 전에 "연결 없음"으로 판단하면 그 사이에
	 * 열린 스트림이 새 알림도 고쳐진 수도 못 받는다(Codex 지적). 안 읽은 수는 NotificationStream.refreshUnreadCount 가
	 * 회원별 잠금 안에서 새 트랜잭션(UnreadCounter)으로 센다. 실패해도 이미 저장한 알림은 그대로다(AfterCommit 이 로그만 남긴다).
	 */
	private void pushAfterCommit(long recipientId, Long notificationId) {
		if (notificationId == null) {
			return;
		}
		AfterCommit.run(() -> {
			if (!stream.hasConnections(recipientId)) {
				return;
			}
			mapper.findItem(recipientId, notificationId).ifPresent(item -> {
				stream.sendNotification(recipientId, item);
				stream.refreshUnreadCount(recipientId, () -> unreadCounter.count(recipientId));
			});
		});
	}
}
