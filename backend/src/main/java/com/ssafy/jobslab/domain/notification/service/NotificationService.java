package com.ssafy.jobslab.domain.notification.service;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.notification.NotificationMessages;
import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.TargetType;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.AiJobRef;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.NotificationInsert;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 알림 한 건을 저장한다 (WD-01). 이벤트 리스너와 (다음 PR 의) 마감 스케줄러가 부른다.
 */
@Service
public class NotificationService {

	/** 작업이 끝난 뒤 리스너가 알림을 만들 때까지 걸릴 수 있다고 보는 최대 시간(초). 리스너는 커밋 직후 바로 돈다. */
	static final long PENDING_NOTICE_WINDOW_SECONDS = 60;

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
	 * dedupeKey 가 있으면 갱신한 알림의 키도 이번 키로 바꾸고, 새로 저장할 때도 이 키를 쓴다. 같은 키의 알림이 이미 있으면 건너뛴다
	 * (화면이 이 시도의 결과를 이미 봤다는 신호가 먼저 와서 읽음 상태로 자리를 잡아 둔 경우).
	 * 저장했으면 true, 시각만 갱신했거나 건너뛰었으면 false 다. 건너뛰는 경우는 create 와 같다.
	 */
	@Transactional(propagation = Propagation.REQUIRES_NEW)
	public boolean createOrRefreshUnread(long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId,
			String dedupeKey, String message) {
		if (actorId != null && actorId == recipientId) {
			return false;
		}
		// create 와 같은 순서(users 행을 먼저 잠금). 같은 사람의 알림 저장이 한 줄로 서므로 "있으면 갱신, 없으면 저장"이 겹치지 않는다.
		if (mapper.lockActiveUser(recipientId).isEmpty()) {
			return false;
		}
		if (dedupeKey != null && mapper.countByDedupeKey(dedupeKey) > 0) {
			return false;
		}
		if (mapper.refreshUnread(recipientId, type.name(), targetType.name(), targetId, dedupeKey) > 0) {
			return false;
		}
		return insert(recipientId, type, targetType, targetId, actorId, dedupeKey, message);
	}

	/**
	 * AI 작업 알림이 가리키는 "이번 시도"의 키. 작업이 SUCCEEDED·FAILED 가 된 시각(API 의 finishedAt, 초 단위)과 종류로 정한다.
	 * [다시 시도]는 상태가 바뀔 때마다 시각이 달라지므로 시도마다 키가 다르다. 알림을 만드는 쪽(리스너)과 화면의 읽음 신호가 같은 값을 계산한다.
	 */
	public static String aiJobNoticeKey(long jobId, NotificationType type, LocalDateTime finishedAt) {
		return "AIJ:" + jobId + ":" + (type == NotificationType.AI_JOB_SUCCEEDED ? "S" : "F") + ":"
				+ finishedAt.toEpochSecond(ZoneOffset.UTC);
	}

	/**
	 * 화면이 AI 작업의 최종 결과(성공·실패)를 받았다는 신호(POST /api/ai-jobs/{id}/seen). 이 작업의 완료·실패 알림이 안 읽은 채 남지 않게 한다.
	 * <ol>
	 * <li>알림이 이미 있으면(알림 먼저): 이 작업의 안 읽은 같은 종류 알림을 읽음으로 바꾼다(이전 시도의 알림 포함).</li>
	 * <li>아직 없으면(신호 먼저): 이번 시도 키로 읽음 알림을 미리 저장한다. 나중에 리스너가 같은 키로 저장하려 하면 UNIQUE 로 건너뛴다.</li>
	 * </ol>
	 * 두 순서 모두 users 행 잠금(알림을 저장할 때와 같은 순서) 안에서 하므로 어느 쪽이 먼저든 결과가 같다.
	 * 진행 중인 작업, 이미 다른 시도로 넘어간 신호(observedFinishedAt 이 지금 완료 시각과 다름)는 아무것도 하지 않는다.
	 * 남의 작업이거나 없으면 404 다. 읽음 처리했거나 자리를 잡았으면 true.
	 */
	@Transactional
	public boolean markAiJobSeen(long userId, long jobId, LocalDateTime observedFinishedAt) {
		// users 행을 먼저 잠근다(알림 저장과 같은 순서). 잠근 뒤에 읽어야 방금 커밋된 알림·상태가 보인다
		// (MySQL 기본 격리에서는 첫 일반 SELECT 가 스냅숏을 정한다. 잠금 읽기는 정하지 않는다).
		if (mapper.lockActiveUser(userId).isEmpty()) {
			return false;
		}
		AiJobRef job = mapper.findAiJob(jobId).filter(j -> j.ownerId() == userId)
				.orElseThrow(() -> ApiException.notFound("AI_JOB_NOT_FOUND", "AI 작업을 찾을 수 없어요."));
		NotificationType type = switch (job.status()) {
			case "SUCCEEDED" -> NotificationType.AI_JOB_SUCCEEDED;
			case "FAILED" -> NotificationType.AI_JOB_FAILED;
			default -> null; // 진행 중이면 화면이 받은 건 최종 상태가 아니다
		};
		if (type == null) {
			return false;
		}
		if (observedFinishedAt != null
				&& !observedFinishedAt.truncatedTo(ChronoUnit.SECONDS).equals(job.updatedAt().truncatedTo(ChronoUnit.SECONDS))) {
			return false; // 이미 다음 시도의 결과가 나왔다. 지난 시도의 늦은 신호로 새 알림을 읽음 처리하지 않는다.
		}
		boolean markedRead = mapper.markAiJobNoticesRead(userId, type.name(), jobId) > 0;
		boolean changed = markedRead;
		String key = aiJobNoticeKey(jobId, type, job.updatedAt());
		// 자리 잡기는 "리스너가 아직 이 시도의 알림을 못 만들었을" 만큼 방금 끝난 작업에만 한다.
		// 오래전에 끝난 작업을 주소(?aiJobId=)로 다시 열 때 알림이 없다고(90일 정리·이 기능 전에 만든 알림은 키가 없다) 새 알림을 만들지 않게 한다.
		if (job.finishedAgoSeconds() <= PENDING_NOTICE_WINDOW_SECONDS && mapper.countByDedupeKey(key) == 0) {
			try {
				NotificationInsert row = new NotificationInsert(userId, type.name(), TargetType.AI_JOB.name(), jobId, null,
						NotificationMessages.ofAiJob(type, job.feature()), key);
				mapper.insertRead(row);
				changed = true;
			} catch (DuplicateKeyException e) {
				// 같은 키가 이미 있다. 위 확인과 저장 사이에 다른 저장이 끼어든 경우라서 그대로 둔다.
			}
		}
		if (markedRead) {
			// 안 읽던 알림을 읽음으로 바꿨으니 열려 있는 벨(SSE)에도 줄어든 수를 보낸다. 미리 저장하는 읽음 알림은 안 읽은 수를 바꾸지 않는다.
			pushUnreadCountAfterCommit(userId);
		}
		return changed;
	}

	/** 안 읽은 수가 바뀐 뒤 커밋이 끝나면 열린 SSE 연결에 새 수를 보낸다(NotificationQueryService 의 읽음 처리와 같은 방식). */
	private void pushUnreadCountAfterCommit(long userId) {
		AfterCommit.run(() -> {
			if (stream.hasConnections(userId)) {
				stream.refreshUnreadCount(userId, () -> unreadCounter.count(userId));
			}
		});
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
