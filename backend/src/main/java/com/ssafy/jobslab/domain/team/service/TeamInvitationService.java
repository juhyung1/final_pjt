package com.ssafy.jobslab.domain.team.service;

import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.notification.NotificationMessages;
import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.TargetType;
import com.ssafy.jobslab.domain.notification.dto.NotificationDtos.TeamInvitation;
import com.ssafy.jobslab.domain.notification.service.NotificationQueryService;
import com.ssafy.jobslab.domain.notification.service.NotificationService;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamResponse;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRow;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 회원을 지정해 팀에 초대한다 (WT-07, 12/23). 초대 코드로 합류하는 길(TeamService.join)은 그대로 있다.
 * <p>
 * 초대장은 따로 표를 두지 않고 TEAM_INVITED 알림 한 건이다: 받는 사람 user_id, 팀 target_id, 초대한 사람 actor_id.
 * 수락·거절하면 그 알림을 지운다. 알림은 90일이 지나면 정리되므로 답하지 않은 초대도 그때 끝난다.
 * 같은 팀이 같은 사람을 겹쳐 초대하지 않게 dedupe_key("TI:팀:회원")를 쓴다. 거절한 뒤에는 키도 지워져 다시 초대할 수 있다.
 */
@Service
public class TeamInvitationService {

	private final TeamService teams;
	private final NotificationService notifications;
	private final NotificationQueryService inbox;
	private final JdbcTemplate db;

	public TeamInvitationService(TeamService teams, NotificationService notifications, NotificationQueryService inbox, JdbcTemplate db) {
		this.teams = teams;
		this.notifications = notifications;
		this.inbox = inbox;
		this.db = db;
	}

	/**
	 * 초대를 보낸다. 트랜잭션을 열지 않는다: 확인은 읽기뿐이고, 저장(NotificationService.create)은 받는 사람 행을 잠그는 새 트랜잭션이다.
	 * 여기서 내 행까지 잠그면 두 사람이 서로 초대할 때 서로를 기다리게 된다.
	 */
	public void invite(long userId, long inviteeId) {
		if (userId == inviteeId) {
			throw new ApiException(HttpStatus.CONFLICT, "SELF_INVITE", "나 자신은 초대할 수 없어요.");
		}
		Integer active = db.queryForObject("SELECT COUNT(*) FROM users WHERE id = ? AND status = 'ACTIVE'", Integer.class, inviteeId);
		if (active == null || active == 0) {
			throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
		}
		TeamRow team = teams.requireInvitable(userId, inviteeId);
		boolean sent = notifications.create(inviteeId, NotificationType.TEAM_INVITED, TargetType.TEAM, team.id(), userId,
				"TI:" + team.id() + ":" + inviteeId, NotificationMessages.teamInvited(team.name()));
		if (!sent) {
			throw new ApiException(HttpStatus.CONFLICT, "ALREADY_INVITED", "이미 초대했어요. 답을 기다리고 있어요.");
		}
	}

	/** 수락해 합류하고 초대 알림을 지운다. 합류가 거절되면(이미 팀 있음·정원·끝난 초대) 알림도 그대로 둔다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public TeamResponse accept(long userId, long invitationId) {
		TeamInvitation invitation = inbox.findTeamInvitation(userId, invitationId).orElseThrow(TeamInvitationService::notFound);
		TeamResponse team = teams.joinInvited(userId, invitation.teamId(), invitation.inviterId());
		// 회원 행을 잠근 뒤에 지운다. 그 사이 다른 탭에서 거절해 이미 없어졌으면 합류까지 되돌린다.
		if (!inbox.removeTeamInvitation(userId, invitationId)) {
			throw notFound();
		}
		return team;
	}

	/** 거절한다. 초대한 사람에게는 알리지 않는다. */
	public void decline(long userId, long invitationId) {
		if (!inbox.removeTeamInvitation(userId, invitationId)) {
			throw notFound();
		}
	}

	private static ApiException notFound() {
		return ApiException.notFound("INVITATION_NOT_FOUND", "초대를 찾을 수 없어요.");
	}
}
