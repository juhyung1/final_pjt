package com.ssafy.jobslab.domain.team.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamResponse;
import com.ssafy.jobslab.domain.team.service.TeamInvitationService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 회원을 지정한 팀 초대 (WT-07). 모두 회원 전용이고, 받은 초대는 본인만 답할 수 있다(남의 초대는 404). */
@Tag(name = "팀")
@RestController
public class TeamInvitationController {

	private final TeamInvitationService service;
	private final CurrentUser currentUser;

	public TeamInvitationController(TeamInvitationService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "회원을 내 팀에 초대", description = "상대의 알림(TEAM_INVITED)으로 간다. 팀 없음 404 NOT_IN_TEAM, 없는 회원 404 USER_NOT_FOUND, "
			+ "상대가 이미 팀에 있음 409 INVITEE_IN_TEAM, 정원 409 TEAM_FULL, 답을 기다리는 초대가 있음 409 ALREADY_INVITED, 나 자신 409 SELF_INVITE.")
	@PostMapping("/api/users/{id}/team-invitation")
	public ResponseEntity<Void> invite(Authentication auth, @PathVariable long id) {
		service.invite(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "팀 초대 수락", description = "id 는 초대 알림의 id. 합류한 팀을 돌려준다. 없는·남의 초대 404 INVITATION_NOT_FOUND, 이미 팀 있음 409 ALREADY_IN_TEAM, "
			+ "정원 409 TEAM_FULL, 초대한 사람이 팀을 나감 409 INVITATION_EXPIRED.")
	@PostMapping("/api/team-invitations/{id}/accept")
	public TeamResponse accept(Authentication auth, @PathVariable long id) {
		return service.accept(currentUser.requireId(auth), id);
	}

	@Operation(summary = "팀 초대 거절", description = "초대 알림을 지운다. 없는·남의 초대 404 INVITATION_NOT_FOUND.")
	@DeleteMapping("/api/team-invitations/{id}")
	public ResponseEntity<Void> decline(Authentication auth, @PathVariable long id) {
		service.decline(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}
}
