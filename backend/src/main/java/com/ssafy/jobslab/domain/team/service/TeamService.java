package com.ssafy.jobslab.domain.team.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.notification.event.TeamJoinedEvent;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.CompetencyRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.CompetencyTag;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.Member;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.Owner;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ShareResponse;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.SharedItem;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.SharedRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamResponse;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamWrite;
import com.ssafy.jobslab.domain.team.dto.TeamDtos;
import com.ssafy.jobslab.domain.team.mapper.TeamMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL11 팀 만들기·합류·나가기와 경험 공유 (WD-01).
 * <p>
 * 한 사람은 한 팀에만 든다(team_member.user_id UNIQUE). 팀 이름·초대 코드 형식은 요청 DTO 가 검사하고,
 * 여기서는 상태 규칙(이미 팀 있음·정원·없는 코드)을 본다.
 * <p>
 * 잠금 순서는 모든 변경 요청이 같다: users 행(AnalysisInputLock, 팔로우·탈퇴와 같은 FOR UPDATE + ACTIVE 재확인)
 * → team 행 → experience 행. 피드백 쓰기(FeedbackService.create)도 같은 순서고 거꾸로 잡는 곳이 없어 교착이 생기지 않는다
 * (경험 삭제는 users → experience → 공유·피드백 행이고 team 행은 잡지 않는다).
 * team 행 잠금은 같은 팀에 동시에 합류해도 정원(10명)이 넘지 않게 하고, 마지막 팀원이 나가 팀을 지우는 순간
 * 합류가 겹쳐도 팀이 지워지다 FK 오류가 나지 않게 한다. 팀·합류·공유 변경은 잠근 뒤의 값을 봐야 하므로
 * READ_COMMITTED 다(MySQL 기본 REPEATABLE READ 는 먼저 읽은 스냅샷을 끝까지 쓴다. 팔로우와 같은 이유).
 * <p>
 * 알림 (WD-06): 합류는 팀원을 넣은 뒤 이 트랜잭션 안에서 TeamJoinedEvent 를 한 번 발행한다. 받는 사람(합류한 본인을 뺀 팀원)은
 * NotificationEventListener 가 고르고, 리스너는 AFTER_COMMIT 이라 합류가 409·404 로 끝나면 알림이 생기지 않는다.
 * 팀 만들기는 팀원이 만든 사람 한 명뿐이라 알릴 사람이 없어 발행하지 않는다.
 */
@Service
@Transactional
public class TeamService {

	public static final int MAX_PAGE_SIZE = 50;
	private static final int MAX_CODE_ATTEMPTS = 10;

	private final TeamMapper mapper;
	private final AnalysisInputLock userLock;
	private final InviteCodeGenerator codes;
	private final ApplicationEventPublisher events;

	public TeamService(TeamMapper mapper, AnalysisInputLock userLock, InviteCodeGenerator codes, ApplicationEventPublisher events) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.codes = codes;
		this.events = events;
	}

	@Transactional(isolation = Isolation.READ_COMMITTED)
	public TeamResponse create(long userId, String name) {
		userLock.lock(userId);
		if (mapper.findTeamIdByUser(userId).isPresent()) {
			throw alreadyInTeam();
		}
		TeamWrite write = insertTeamWithFreshCode(name.strip(), userId);
		addMember(write.getId(), userId);
		return response(write.getId(), userId);
	}

	/** 코드가 이미 있으면(UNIQUE 위반) 새로 만들어 다시 넣는다. 위반은 문장 하나만 되돌려 트랜잭션은 이어진다. */
	private TeamWrite insertTeamWithFreshCode(String name, long userId) {
		for (int attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt++) {
			TeamWrite write = new TeamWrite(name, codes.next(), userId);
			try {
				mapper.insertTeam(write);
				return write;
			} catch (DuplicateKeyException e) {
				// 다음 코드로 다시 시도
			}
		}
		throw new IllegalStateException("초대 코드를 " + MAX_CODE_ATTEMPTS + "번 만들었지만 모두 겹쳤어요.");
	}

	@Transactional(isolation = Isolation.READ_COMMITTED)
	public TeamResponse join(long userId, String inviteCode) {
		userLock.lock(userId);
		// 이미 팀이 있으면 코드를 보지 않고 409 다. 팀원이 코드를 바꿔 넣어 보며 다른 팀을 찾아내지 못하게 한다.
		if (mapper.findTeamIdByUser(userId).isPresent()) {
			throw alreadyInTeam();
		}
		TeamRow team = mapper.lockTeamByCode(inviteCode.toUpperCase(Locale.ROOT))
				.orElseThrow(() -> ApiException.notFound("INVITE_CODE_NOT_FOUND", "초대 코드를 찾을 수 없어요."));
		return enter(team.id(), userId);
	}

	/**
	 * 초대를 수락해 합류한다(TeamInvitationService.accept 의 트랜잭션 안에서만 부른다). 잠금 순서와 규칙은 join 과 같다.
	 * 초대한 사람이 그 팀에 없으면(나갔거나 탈퇴) 초대가 끝난 것으로 본다. team 행을 잠근 뒤에 확인한다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	TeamResponse joinInvited(long userId, long teamId, Long inviterId) {
		userLock.lock(userId);
		if (mapper.findTeamIdByUser(userId).isPresent()) {
			throw alreadyInTeam();
		}
		boolean valid = mapper.lockTeam(teamId).isPresent() && inviterId != null
				&& mapper.findTeamIdByUser(inviterId).filter(id -> id == teamId).isPresent();
		if (!valid) {
			throw new ApiException(HttpStatus.CONFLICT, "INVITATION_EXPIRED", "초대가 끝났어요. 초대한 사람이 팀을 나갔거나 팀이 없어졌어요.");
		}
		return enter(teamId, userId);
	}

	/** team 행을 잠근 상태에서 정원을 확인하고 팀원으로 넣는다. */
	private TeamResponse enter(long teamId, long userId) {
		requireSeat(teamId);
		addMember(teamId, userId);
		events.publishEvent(new TeamJoinedEvent(teamId, userId));
		return response(teamId, userId);
	}

	private void requireSeat(long teamId) {
		if (mapper.countMembers(teamId) >= TeamDtos.MAX_MEMBERS) {
			throw new ApiException(HttpStatus.CONFLICT, "TEAM_FULL", "팀이 가득 찼어요. 한 팀은 " + TeamDtos.MAX_MEMBERS + "명까지예요.");
		}
	}

	/**
	 * 초대할 수 있는지 보고 내 팀을 돌려준다. 팀 없음 404 NOT_IN_TEAM, 상대가 이미 팀에 있음 409 INVITEE_IN_TEAM, 정원 409 TEAM_FULL.
	 * 잠그지 않는다: 보낸 뒤 상황이 바뀌어도 수락할 때 다시 확인한다.
	 */
	@Transactional(readOnly = true)
	TeamRow requireInvitable(long userId, long inviteeId) {
		TeamRow team = mapper.findTeamIdByUser(userId).flatMap(mapper::findTeam).orElseThrow(TeamService::notInTeam);
		if (mapper.findTeamIdByUser(inviteeId).isPresent()) {
			throw new ApiException(HttpStatus.CONFLICT, "INVITEE_IN_TEAM", "이미 팀에 들어 있는 회원이에요.");
		}
		requireSeat(team.id());
		return team;
	}

	/** team_member UNIQUE 위반은 동시에 두 번 합류한 경우다. 이미 팀이 있는 것과 같은 409 로 돌려준다. */
	private void addMember(long teamId, long userId) {
		try {
			mapper.insertMember(teamId, userId);
		} catch (DuplicateKeyException e) {
			throw alreadyInTeam();
		}
	}

	/** 내 팀. 팀이 없으면 null 이다(컨트롤러가 200 과 빈 본문으로 내린다). 다른 팀 API 는 그대로 404 NOT_IN_TEAM 이다. */
	@Transactional(readOnly = true)
	public TeamResponse me(long userId) {
		Long teamId = mapper.findTeamIdByUser(userId).orElse(null);
		return teamId == null ? null : response(teamId, userId);
	}

	/**
	 * 팀을 나간다. 이미 팀이 없어도 204 다(두 번 눌러도 같은 결과).
	 * 내 공유는 모두 취소하고, 내가 쓴 피드백은 남긴다. 마지막 팀원이면 팀·공유·피드백을 지운다.
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void leave(long userId) {
		userLock.lock(userId);
		Long teamId = mapper.findTeamIdByUser(userId).orElse(null);
		if (teamId == null) {
			return;
		}
		mapper.lockTeam(teamId);
		mapper.deleteSharesOfUser(teamId, userId);
		mapper.deleteMember(teamId, userId);
		if (mapper.countMembers(teamId) == 0) {
			mapper.deleteFeedbacksByTeam(teamId);
			mapper.deleteSharesByTeam(teamId);
			mapper.deleteTeam(teamId);
		}
	}

	/** 내 경험을 내 팀에 공유한다. 팀이 없으면 404 NOT_IN_TEAM, 남의 경험은 404 EXPERIENCE_NOT_FOUND, 이미 공유 중이면 409. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public ShareResponse share(long userId, long experienceId) {
		userLock.lock(userId);
		long teamId = mapper.findTeamIdByUser(userId).orElseThrow(TeamService::notInTeam);
		mapper.lockTeam(teamId);
		mapper.lockOwnedExperience(experienceId, userId).orElseThrow(TeamService::experienceNotFound);
		if (mapper.countShare(teamId, experienceId) > 0) {
			throw alreadyShared();
		}
		try {
			mapper.insertShare(teamId, experienceId);
		} catch (DuplicateKeyException e) {
			throw alreadyShared();
		}
		return new ShareResponse(experienceId, true);
	}

	/** 공유를 끈다. 이미 꺼져 있거나 팀이 없어도 204 다. 남의 경험이면 404. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void unshare(long userId, long experienceId) {
		userLock.lock(userId);
		Long teamId = mapper.findTeamIdByUser(userId).orElse(null);
		if (teamId != null) {
			mapper.lockTeam(teamId);
		}
		mapper.lockOwnedExperience(experienceId, userId).orElseThrow(TeamService::experienceNotFound);
		if (teamId != null) {
			mapper.deleteShare(teamId, experienceId);
		}
	}

	@Transactional(readOnly = true)
	public PageResponse<SharedItem> shares(long userId, int page, int size) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		long teamId = mapper.findTeamIdByUser(userId).orElseThrow(TeamService::notInTeam);
		List<SharedRow> rows = mapper.findShares(teamId, page * size, size);
		Map<Long, List<CompetencyTag>> tags = new LinkedHashMap<>();
		if (!rows.isEmpty()) {
			for (CompetencyRow c : mapper.findCompetencies(rows.stream().map(SharedRow::experienceId).toList())) {
				tags.computeIfAbsent(c.experienceId(), k -> new ArrayList<>())
						.add(new CompetencyTag(c.competencyId(), c.name(), c.level()));
			}
		}
		List<SharedItem> content = rows.stream()
				.map(r -> new SharedItem(r.experienceId(), new Owner(r.ownerId(), r.ownerNickname()), r.doneDate(), r.type(),
						r.task(), tags.getOrDefault(r.experienceId(), List.of()), r.feedbackCount(), r.ownerId() == userId))
				.toList();
		return new PageResponse<>(content, page, size, mapper.countShares(teamId));
	}

	private TeamResponse response(long teamId, long viewerId) {
		TeamRow team = mapper.findTeam(teamId).orElseThrow(TeamService::notInTeam);
		List<Member> members = mapper.findMembers(teamId).stream()
				.map(m -> new Member(m.userId(), m.nickname(), m.userId() == viewerId)).toList();
		return new TeamResponse(team.id(), team.name(), team.inviteCode(), members.size(), members);
	}

	private static ApiException alreadyInTeam() {
		return new ApiException(HttpStatus.CONFLICT, "ALREADY_IN_TEAM", "이미 팀에 들어 있어요. 한 사람은 한 팀에만 들 수 있어요.");
	}

	private static ApiException alreadyShared() {
		return new ApiException(HttpStatus.CONFLICT, "ALREADY_SHARED", "이미 팀에 공유한 기록이에요.");
	}

	static ApiException notInTeam() {
		return ApiException.notFound("NOT_IN_TEAM", "아직 팀이 없어요.");
	}

	static ApiException experienceNotFound() {
		return ApiException.notFound("EXPERIENCE_NOT_FOUND", "경험 기록을 찾을 수 없어요.");
	}

}
