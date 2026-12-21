package com.ssafy.jobslab.domain.team.service;

import java.util.List;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.notification.event.FeedbackAdoptedEvent;
import com.ssafy.jobslab.domain.notification.event.FeedbackCreatedEvent;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ExperienceLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackAuthor;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackItem;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackList;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackWrite;
import com.ssafy.jobslab.domain.team.mapper.TeamMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL11 공유된 경험에 대한 피드백 읽기·쓰기·수정·삭제와 채택 (WD-01, 수정은 12/21).
 * <p>
 * 읽기·쓰기는 경험 주인과 "그 경험이 공유된 팀의 지금 팀원"만 한다. 그 밖은 없는 경험과 같은 404 다(팀을 나가면 바로 막힌다).
 * 채택·채택 취소는 경험 주인만 한다. 주인이 아니어도 볼 수 있는 사람이면 403 NOT_OWNER, 볼 수 없는 사람이면 404 다.
 * 채택은 화면에 "채택한 피드백"으로 보이기만 한다. 분석 점수·근거·AI 브리핑 계산에는 들어가지 않는다.
 * <p>
 * 잠금 순서: 쓰기는 users 행(작성자) → team 행 → experience 행이다. TeamService 의 합류·공유·공유 취소·나가기도
 * 모두 users → team → experience 라서 거꾸로 잡는 곳이 없다. 쓰기가 experience 를 먼저 잡으면 안 되는 이유: MySQL(InnoDB)은
 * peer_feedback 를 넣을 때 FK(team_id) 검사로 team 행에 공유 잠금을 걸어서, "team 을 잡고 experience 를 기다리는" 공유 취소와
 * "experience 를 잡고 team 을 기다리는" 쓰기가 서로 기다리는 교착이 된다(실제 MySQL 에서 500 으로 재현했다).
 * 경험 삭제·수정(ExperienceService)은 users → experience 라 겹치면 그쪽이 끝날 때까지 기다렸다가 404 가 된다(FK 오류 500 이 아니라).
 * 채택·수정·삭제는 피드백 행 하나만 잠그고 다른 행을 기다리지 않으므로 순서에 끼지 않는다.
 * <p>
 * 알림 (WD-06): 쓰기와 채택은 저장이 끝난 뒤 이 트랜잭션 안에서 이벤트를 한 번 발행한다. 받는 사람 찾기·자기 자신 제외는
 * NotificationEventListener 가 하고, 리스너는 AFTER_COMMIT 이라 롤백되면(403·404·409 포함) 알림이 생기지 않는다.
 * 채택은 이미 채택된 것을 다시 눌러도 200 이므로(멱등) 잠근 뒤에 읽은 채택 여부가 false 였을 때만 발행한다.
 */
@Service
@Transactional
public class FeedbackService {

	private final TeamMapper mapper;
	private final AnalysisInputLock userLock;
	private final ApplicationEventPublisher events;

	public FeedbackService(TeamMapper mapper, AnalysisInputLock userLock, ApplicationEventPublisher events) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.events = events;
	}

	/**
	 * 주인은 이 경험에 달린 피드백을 모두 본다(공유를 끈 뒤에도, 채택한 것을 보려고). 팀원은 이 경험이 내 팀에
	 * 공유 중일 때 내 팀에서 쓴 것만 본다. shared 는 이 경험이 지금 내 팀에 공유 중인지.
	 */
	@Transactional(readOnly = true)
	public FeedbackList list(long viewerId, long experienceId) {
		long ownerId = mapper.findExperienceOwner(experienceId).orElseThrow(TeamService::experienceNotFound);
		Long teamId = mapper.findTeamIdByUser(viewerId).orElse(null);
		boolean shared = teamId != null && mapper.countShare(teamId, experienceId) > 0;
		List<FeedbackRow> rows;
		if (ownerId == viewerId) {
			rows = mapper.findFeedbacks(experienceId, null);
		} else if (shared) {
			rows = mapper.findFeedbacks(experienceId, teamId);
		} else {
			throw TeamService.experienceNotFound();
		}
		return new FeedbackList(shared, rows.stream().map(r -> item(viewerId, r)).toList());
	}

	/** 공유된 경험에 피드백을 쓴다. 내 경험은 403 OWN_EXPERIENCE, 공유 안 된 경험·다른 팀·없는 경험은 404. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public FeedbackItem create(long userId, long experienceId, String body) {
		userLock.lock(userId);
		long ownerId = mapper.findExperienceOwner(experienceId).orElseThrow(TeamService::experienceNotFound);
		if (ownerId == userId) {
			throw new ApiException(HttpStatus.FORBIDDEN, "OWN_EXPERIENCE", "내 기록에는 피드백을 쓸 수 없어요.");
		}
		// 팀 확인은 잠그지 않고 먼저 한다(공유되지 않은 경험의 행을 괜히 잠그지 않으려고). 내 users 행을 잠갔으니 내 팀은 바뀌지 않는다.
		long teamId = mapper.findTeamIdByUser(userId).filter(t -> mapper.countShare(t, experienceId) > 0)
				.orElseThrow(TeamService::experienceNotFound);
		// team → experience 순으로 잠그고(다른 경로와 같은 순서), 잠근 뒤 공유를 다시 본다.
		// 주인이 그 사이 공유를 끄거나 경험을 지웠으면 404 가 된다.
		mapper.lockTeam(teamId).orElseThrow(TeamService::experienceNotFound);
		ExperienceLock experience = mapper.lockExperience(experienceId).orElseThrow(TeamService::experienceNotFound);
		if (mapper.countShare(teamId, experienceId) == 0) {
			throw TeamService.experienceNotFound();
		}
		FeedbackWrite write = new FeedbackWrite(experienceId, teamId, userId, body.strip(), experience.revision());
		mapper.insertFeedback(write);
		events.publishEvent(new FeedbackCreatedEvent(write.getId(), experienceId, userId));
		return item(userId, mapper.findFeedback(write.getId()).orElseThrow());
	}

	/** 작성자는 언제나 자기 피드백을 지운다(팀을 나간 뒤에도). 다른 사람은 보이면 403 NOT_AUTHOR, 안 보이면 404. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void delete(long userId, long id) {
		FeedbackLock feedback = mapper.lockFeedback(id).orElseThrow(FeedbackService::feedbackNotFound);
		if (feedback.authorId() != userId) {
			if (canSee(userId, feedback)) {
				throw new ApiException(HttpStatus.FORBIDDEN, "NOT_AUTHOR", "작성자만 지울 수 있어요.");
			}
			throw feedbackNotFound();
		}
		mapper.deleteFeedback(id);
	}

	/**
	 * 작성자가 글을 고친다(12/21 QA). 지금 볼 수 있는 피드백만 고친다: 팀을 나갔거나 공유가 꺼졌으면 404 다(지우기는 된다).
	 * 다른 사람은 보이면 403 NOT_AUTHOR, 안 보이면 404. 채택된 피드백은 409 FEEDBACK_ADOPTED 다.
	 * 주인이 채택한 글이 주인 모르게 바뀌지 않게 하려고 막는다(채택을 취소하면 다시 고칠 수 있다).
	 * 글이 그대로면 바꾸지 않고 200 이다. 알림은 새로 보내지 않는다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public FeedbackItem update(long userId, long id, String body) {
		FeedbackLock feedback = mapper.lockFeedback(id).orElseThrow(FeedbackService::feedbackNotFound);
		boolean visible = canSee(userId, feedback);
		if (feedback.authorId() != userId) {
			if (visible) {
				throw new ApiException(HttpStatus.FORBIDDEN, "NOT_AUTHOR", "작성자만 고칠 수 있어요.");
			}
			throw feedbackNotFound();
		}
		if (!visible) {
			throw feedbackNotFound();
		}
		if (feedback.adopted()) {
			throw new ApiException(HttpStatus.CONFLICT, "FEEDBACK_ADOPTED", "채택된 피드백은 고칠 수 없어요.");
		}
		// 글이 그대로면 바꾸지 않는다("(수정됨)"이 붙지 않게). 비교는 Java 에서 한다: MySQL 기본 정렬 규칙은 대소문자를 같게 보아
		// SQL 의 body <> ? 로 거르면 대소문자만 고친 글이 저장되지 않는다.
		String text = body.strip();
		FeedbackRow current = mapper.findFeedback(id).orElseThrow(FeedbackService::feedbackNotFound);
		if (current.body().equals(text)) {
			return item(userId, current);
		}
		mapper.updateFeedback(id, text);
		return item(userId, mapper.findFeedback(id).orElseThrow());
	}

	/** 채택한다. 이미 채택돼 있어도 같은 결과(200)다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public FeedbackItem adopt(long userId, long id) {
		FeedbackLock feedback = lockForOwner(userId, id);
		mapper.adoptFeedback(id);
		if (!feedback.adopted()) {
			events.publishEvent(new FeedbackAdoptedEvent(id, userId));
		}
		return item(userId, mapper.findFeedback(id).orElseThrow());
	}

	/** 채택을 취소한다. 채택돼 있지 않아도 204 다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void unadopt(long userId, long id) {
		lockForOwner(userId, id);
		mapper.unadoptFeedback(id);
	}

	private FeedbackLock lockForOwner(long userId, long id) {
		FeedbackLock feedback = mapper.lockFeedback(id).orElseThrow(FeedbackService::feedbackNotFound);
		long ownerId = mapper.findExperienceOwner(feedback.experienceId()).orElseThrow(FeedbackService::feedbackNotFound);
		if (ownerId != userId) {
			if (canSee(userId, feedback)) {
				throw new ApiException(HttpStatus.FORBIDDEN, "NOT_OWNER", "기록 주인만 채택할 수 있어요.");
			}
			throw feedbackNotFound();
		}
		return feedback;
	}

	/** 이 피드백을 볼 수 있는 사람인지: 경험 주인, 또는 피드백이 쓰인 팀의 지금 팀원이면서 그 경험이 아직 그 팀에 공유 중. */
	private boolean canSee(long userId, FeedbackLock feedback) {
		if (mapper.findExperienceOwner(feedback.experienceId()).filter(owner -> owner == userId).isPresent()) {
			return true;
		}
		return mapper.findTeamIdByUser(userId).filter(team -> team == feedback.teamId()).isPresent()
				&& mapper.countShare(feedback.teamId(), feedback.experienceId()) > 0;
	}

	private static FeedbackItem item(long viewerId, FeedbackRow r) {
		return new FeedbackItem(r.id(), FeedbackAuthor.of(r.authorId(), r.authorNickname(), r.authorStatus(), r.authorLeft()), r.body(),
				r.adopted(), r.createdAt(), r.authorId() == viewerId, r.updatedAt());
	}

	private static ApiException feedbackNotFound() {
		return ApiException.notFound("FEEDBACK_NOT_FOUND", "피드백을 찾을 수 없어요.");
	}

}
