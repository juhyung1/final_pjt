package com.ssafy.jobslab.domain.notification;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import com.ssafy.jobslab.domain.notification.event.AiJobFinishedEvent;
import com.ssafy.jobslab.domain.notification.event.FeedbackAdoptedEvent;
import com.ssafy.jobslab.domain.notification.event.FeedbackCreatedEvent;
import com.ssafy.jobslab.domain.notification.event.MentorApplicationRejectedEvent;
import com.ssafy.jobslab.domain.notification.event.MentorAssignedEvent;
import com.ssafy.jobslab.domain.notification.event.MentorRevokedEvent;
import com.ssafy.jobslab.domain.notification.event.PostCommentedEvent;
import com.ssafy.jobslab.domain.notification.event.TeamJoinedEvent;
import com.ssafy.jobslab.domain.notification.event.UserFollowedEvent;
import com.ssafy.jobslab.domain.notification.mapper.NotificationMapper;
import com.ssafy.jobslab.domain.notification.service.NotificationService;

/**
 * 도메인 이벤트를 받아 알림을 만든다 (WD-01). 알림 규칙(누구에게, 어떤 종류, 어떤 대상)은 이 클래스 한 곳에 있다.
 * 각 기능 담당자는 서비스에서 이벤트를 한 줄 발행하기만 하면 된다.
 * <p>
 * 모두 AFTER_COMMIT 이다: 원래 기능이 커밋된 뒤에만 알림을 만들고(롤백되면 알림도 없음),
 * 알림이 실패해도 이미 커밋된 원래 기능은 되돌아가지 않는다.
 * 받는 사람 조회는 트랜잭션 밖에서 해도 괜찮다(이미 커밋된 값을 읽는다). 저장은 NotificationService 가 새 트랜잭션에서 한다.
 */
@Component
public class NotificationEventListener {

	private static final Logger log = LoggerFactory.getLogger(NotificationEventListener.class);

	private final NotificationMapper mapper;
	private final NotificationService notifications;

	public NotificationEventListener(NotificationMapper mapper, NotificationService notifications) {
		this.mapper = mapper;
		this.notifications = notifications;
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(FeedbackCreatedEvent event) {
		// 경험이 커밋 뒤에 지워졌으면 받는 사람이 없으니 아무것도 하지 않는다(아래 다른 조회도 같다).
		guard(event, () -> mapper.findExperienceOwner(event.experienceId()).ifPresent(owner ->
				send(event, owner, NotificationType.TEAM_FEEDBACK, TargetType.EXPERIENCE, event.experienceId(), event.authorId(), null,
						NotificationMessages.teamFeedback(mapper.findExperienceTitle(event.experienceId()).orElse(null)))));
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(FeedbackAdoptedEvent event) {
		// 채택을 취소했다가 다시 채택해도(FeedbackService.adopt 가 adopted 가 false 일 때마다 이벤트를 발행) 알림은 한 번만 간다.
		// 피드백 한 건당 채택 알림 하나로 dedupe_key 를 정하면 UNIQUE 위반을 NotificationService 가 조용히 건너뛴다.
		guard(event, () -> mapper.findFeedbackAuthorAndExperience(event.feedbackId()).ifPresent(feedback ->
				send(event, feedback.authorId(), NotificationType.FEEDBACK_ADOPTED, TargetType.EXPERIENCE, feedback.experienceId(), event.adopterId(),
						"FEEDBACK_ADOPTED:" + event.feedbackId(),
						NotificationMessages.feedbackAdopted(titleVisibleTo(feedback.authorId(), feedback.experienceId())))));
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(TeamJoinedEvent event) {
		guard(event, () -> {
			String message = NotificationMessages.teamJoined(mapper.findTeamName(event.teamId()).orElse(null));
			for (long recipient : mapper.findOtherTeamMemberIds(event.teamId(), event.joinedUserId())) {
				send(event, recipient, NotificationType.TEAM_JOINED, TargetType.TEAM, event.teamId(), event.joinedUserId(), null, message);
			}
		});
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(PostCommentedEvent event) {
		guard(event, () -> {
			// 답글이면 원댓글 작성자에게 COMMENT_REPLIED. 삭제된 원댓글의 작성자에게는 보내지 않는다(조회가 비어 있다).
			Long replyRecipient = event.rootCommentId() == null ? null
					: mapper.findActiveCommentAuthor(event.rootCommentId()).orElse(null);
			// 자기 댓글에 단 답글은 여기서 거른다. 아래에서 actorId 를 비우면 NotificationService 의 자기 알림 제외가 걸리지 않는다.
			if (replyRecipient != null && replyRecipient != event.commenterId()) {
				// 익명 글의 글쓴이가 단 답글이면 누가 썼는지 알림에 남기지 않는다(댓글 응답이 작성자를 빼는 것과 같은 규칙).
				Long actorId = event.anonymousPostAuthor() ? null : event.commenterId();
				send(event, replyRecipient, NotificationType.COMMENT_REPLIED, TargetType.POST, event.postId(), actorId);
			}
			// 글 작성자에게 POST_COMMENT. 이미 답글 알림을 받은 사람이면 같은 일로 두 번 보내지 않는다.
			mapper.findPostAuthor(event.postId()).filter(author -> !author.equals(replyRecipient)).ifPresent(author ->
					send(event, author, NotificationType.POST_COMMENT, TargetType.POST, event.postId(), event.commenterId()));
		});
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(UserFollowedEvent event) {
		// 팔로우를 취소했다가 다시 해도 새 팔로워 알림은 한 번만 간다. 팔로워와 팔로우 당한 사람 한 쌍당 알림 하나로 dedupe_key 를 정한다.
		// 90일 정리로 이전 알림이 지워진 뒤에 다시 팔로우하면 키가 비어 있으므로 새 알림이 한 번 더 갈 수 있다.
		guard(event, () ->
				send(event, event.followeeId(), NotificationType.FOLLOWED, TargetType.USER, event.followerId(), event.followerId(),
						"FOLLOWED:" + event.followerId() + ":" + event.followeeId()));
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(MentorAssignedEvent event) {
		// 지정할 때마다 알림이 간다. 키에 발행 시각을 넣어, 해제 뒤 다시 지정해도 같은 키(회원당 하나)에 막히지 않는다.
		// 키가 있는 이유는 같은 이벤트를 두 번 처리해도 알림이 하나만 남게 하기 위해서다.
		guard(event, () ->
				send(event, event.userId(), NotificationType.MENTOR_ASSIGNED, TargetType.USER, event.userId(), null,
						"MENTOR_ASSIGNED:" + event.userId() + ":" + event.occurredAtMillis()));
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(MentorRevokedEvent event) {
		// 해제된 본인에게만 간다. 지정과 같은 이유로 키에 발행 시각을 넣는다.
		guard(event, () ->
				send(event, event.userId(), NotificationType.MENTOR_REVOKED, TargetType.USER, event.userId(), null,
						"MENTOR_REVOKED:" + event.userId() + ":" + event.occurredAtMillis()));
	}

	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
	public void on(MentorApplicationRejectedEvent event) {
		// 신청 한 건은 한 번만 반려되므로 신청 id 로 키를 정한다. 사유가 있으면 문장 끝에 붙는다.
		guard(event, () ->
				send(event, event.userId(), NotificationType.MENTOR_APPLICATION_REJECTED, TargetType.MENTOR_APPLICATION, event.applicationId(), null,
						"MENTOR_APPLICATION_REJECTED:" + event.applicationId(),
						NotificationMessages.mentorApplicationRejected(event.reason())));
	}

	// AiJobRunner 의 FAILED 변경(fail())은 트랜잭션 밖에서 일어난다(실행기 스레드에서 mapper 가 auto-commit).
	// fallbackExecution 이 없으면 트랜잭션이 없을 때 리스너가 아예 실행되지 않는다.
	// 트랜잭션이 없으면 이벤트를 발행하는 시점에 상태가 이미 커밋돼 있으므로 바로 실행해도 안전하다.
	@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
	public void on(AiJobFinishedEvent event) {
		NotificationType type = event.succeeded() ? NotificationType.AI_JOB_SUCCEEDED : NotificationType.AI_JOB_FAILED;
		// 어떤 기능의 결과인지 문장에 넣으려고 작업의 기능(feature)도 함께 읽는다. 이벤트에는 jobId 만 있다.
		// 실패는 [다시 시도]할 때마다 같은 작업이 다시 실패하므로, 아직 안 읽은 같은 작업의 실패 알림이 있으면 새로 쌓지 않고 시각만 갱신한다.
		// 챌린지 이미지는 화면이 그 자리에서 결과를 받고 다시 볼 결과가 없다. 여기로 오는 경우는 서버 재시작 뒤 정리뿐이라 알리지 않는다.
		guard(event, () -> mapper.findAiJob(event.jobId()).filter(job -> !"CHALLENGE_IMAGE".equals(job.feature())).ifPresent(job -> {
			String message = NotificationMessages.ofAiJob(type, job.feature());
			// 키에는 "이번 시도"(완료 시각)가 들어간다. 화면이 이 시도의 결과를 먼저 받았다면(POST /api/ai-jobs/{id}/seen)
			// 같은 키의 읽음 알림이 이미 있어서 아래 저장은 건너뛴다. 순서가 반대면 그 신호가 이 알림을 읽음으로 바꾼다.
			String key = NotificationService.aiJobNoticeKey(event.jobId(), type, job.updatedAt());
			if (type == NotificationType.AI_JOB_FAILED) {
				sendOrRefresh(event, job.ownerId(), type, TargetType.AI_JOB, event.jobId(), key, message);
			} else {
				send(event, job.ownerId(), type, TargetType.AI_JOB, event.jobId(), null, key, message);
			}
		}));
	}

	/** send 와 같지만 안 읽은 같은 알림이 이미 있으면 그 알림의 시각만 갱신한다. 실패는 로그만 남긴다. */
	private void sendOrRefresh(Object event, long recipientId, NotificationType type, TargetType targetType, long targetId, String dedupeKey,
			String message) {
		try {
			notifications.createOrRefreshUnread(recipientId, type, targetType, targetId, null, dedupeKey, message);
		} catch (RuntimeException e) {
			log.warn("알림 저장 실패 event={} recipient={}", event, recipientId, e);
		}
	}

	/**
	 * 받는 사람이 지금 볼 수 있는 경험의 이름만 돌려준다. 주인은 공유를 끈 뒤에도 피드백을 채택할 수 있어서, 채택 시점에는
	 * 피드백 작성자가 팀을 나갔거나 공유가 꺼져 있을 수 있고 그동안 주인이 제목·한 일을 바꿨을 수도 있다.
	 * 그럴 때는 null 을 돌려줘 이름 없는 일반 문장을 쓰게 한다(비공개 글이 알림으로 새지 않게).
	 */
	private String titleVisibleTo(long recipientId, long experienceId) {
		if (mapper.countExperienceSharedToUser(recipientId, experienceId) == 0) {
			return null;
		}
		return mapper.findExperienceTitle(experienceId).orElse(null);
	}

	/** 받는 사람 조회가 실패해도 예외를 밖으로 내보내지 않는다(이유는 send 와 같다). */
	private void guard(Object event, Runnable body) {
		try {
			body.run();
		} catch (RuntimeException e) {
			log.warn("알림 대상 조회 실패 event={}", event, e);
		}
	}

	/**
	 * 받는 사람 한 명에게 저장한다. 실패는 로그만 남기고 다시 던지지 않는다.
	 * AFTER_COMMIT 리스너의 예외는 커밋을 부른 쪽(원래 기능의 호출자)까지 올라가므로,
	 * 알림 때문에 이미 성공한 원래 기능이 실패로 보이면 안 된다. 한 명이 실패해도 다음 사람에게는 계속 보낸다.
	 */
	private void send(Object event, long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId) {
		send(event, recipientId, type, targetType, targetId, actorId, null);
	}

	/** dedupeKey 가 있으면 같은 키의 알림은 한 번만 저장된다. null 이면 매번 저장한다. */
	private void send(Object event, long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId, String dedupeKey) {
		send(event, recipientId, type, targetType, targetId, actorId, dedupeKey, null);
	}

	/** message 가 null 이면 종류별 기본 문장을 쓴다. */
	private void send(Object event, long recipientId, NotificationType type, TargetType targetType, long targetId, Long actorId, String dedupeKey,
			String message) {
		try {
			if (message == null) {
				notifications.create(recipientId, type, targetType, targetId, actorId, dedupeKey);
			} else {
				notifications.create(recipientId, type, targetType, targetId, actorId, dedupeKey, message);
			}
		} catch (RuntimeException e) {
			log.warn("알림 저장 실패 event={} recipient={}", event, recipientId, e);
		}
	}
}
