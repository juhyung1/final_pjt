package com.ssafy.jobslab.domain.team.service;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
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
 * JL11 공유된 경험에 대한 피드백 읽기·쓰기·삭제와 채택 (WD-01).
 * <p>
 * 읽기·쓰기는 경험 주인과 "그 경험이 공유된 팀의 지금 팀원"만 한다. 그 밖은 없는 경험과 같은 404 다(팀을 나가면 바로 막힌다).
 * 채택·채택 취소는 경험 주인만 한다. 주인이 아니어도 볼 수 있는 사람이면 403 NOT_OWNER, 볼 수 없는 사람이면 404 다.
 * 채택은 화면에 "채택한 피드백"으로 보이기만 한다. 분석 점수·근거·AI 브리핑 계산에는 들어가지 않는다.
 * <p>
 * 잠금 순서: 쓰기는 users 행(작성자) → experience 행. 경험 삭제·수정(ExperienceService)도 users → experience 라 겹치면
 * 그쪽이 끝날 때까지 기다렸다가 404 가 된다(FK 오류 500 이 아니라). 채택·삭제는 피드백 행만 잠그고 경험 행은 잠그지 않는다
 * (경험 삭제가 experience → peer_feedback 순으로 잡으므로 거꾸로 잡으면 교착이 생긴다).
 */
@Service
@Transactional
public class FeedbackService {

	private final TeamMapper mapper;
	private final AnalysisInputLock userLock;

	public FeedbackService(TeamMapper mapper, AnalysisInputLock userLock) {
		this.mapper = mapper;
		this.userLock = userLock;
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
		long teamId = mapper.findTeamIdByUser(userId).filter(t -> mapper.countShare(t, experienceId) > 0)
				.orElseThrow(TeamService::experienceNotFound);
		// 경험 행을 잠근 뒤 공유를 다시 본다. 주인이 그 사이 공유를 끄거나 경험을 지웠으면 404 가 된다.
		ExperienceLock experience = mapper.lockExperience(experienceId).orElseThrow(TeamService::experienceNotFound);
		if (mapper.countShare(teamId, experienceId) == 0) {
			throw TeamService.experienceNotFound();
		}
		FeedbackWrite write = new FeedbackWrite(experienceId, teamId, userId, body.strip(), experience.revision());
		mapper.insertFeedback(write);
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

	/** 채택한다. 이미 채택돼 있어도 같은 결과(200)다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public FeedbackItem adopt(long userId, long id) {
		lockForOwner(userId, id);
		mapper.adoptFeedback(id);
		return item(userId, mapper.findFeedback(id).orElseThrow());
	}

	/** 채택을 취소한다. 채택돼 있지 않아도 204 다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void unadopt(long userId, long id) {
		lockForOwner(userId, id);
		mapper.unadoptFeedback(id);
	}

	private void lockForOwner(long userId, long id) {
		FeedbackLock feedback = mapper.lockFeedback(id).orElseThrow(FeedbackService::feedbackNotFound);
		long ownerId = mapper.findExperienceOwner(feedback.experienceId()).orElseThrow(FeedbackService::feedbackNotFound);
		if (ownerId != userId) {
			if (canSee(userId, feedback)) {
				throw new ApiException(HttpStatus.FORBIDDEN, "NOT_OWNER", "기록 주인만 채택할 수 있어요.");
			}
			throw feedbackNotFound();
		}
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
		return new FeedbackItem(r.id(), FeedbackAuthor.of(r.authorId(), r.authorNickname(), r.authorStatus()), r.body(),
				r.adopted(), r.createdAt(), r.authorId() == viewerId);
	}

	private static ApiException feedbackNotFound() {
		return ApiException.notFound("FEEDBACK_NOT_FOUND", "피드백을 찾을 수 없어요.");
	}

}
