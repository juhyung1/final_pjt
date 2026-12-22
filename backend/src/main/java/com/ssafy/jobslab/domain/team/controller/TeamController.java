package com.ssafy.jobslab.domain.team.controller;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.team.dto.TeamDtos.JoinRequest;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ShareRequest;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ShareResponse;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.SharedItem;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRequest;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamResponse;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL11 팀·공유 (WD-01). 모두 회원 전용(SecurityConfig 의 /api/** authenticated)이라 SecurityConfig 변경은 없다.
 * 팀원이 아닌 사람에게는 팀 정보가 없다(GET /api/teams/me 는 200 빈 본문, 나머지는 404 NOT_IN_TEAM). 공유된 경험을 읽는 권한은 TeamService·FeedbackService 가 정한다.
 */
@Tag(name = "팀")
@RestController
public class TeamController {

	private final TeamService service;
	private final CurrentUser currentUser;

	public TeamController(TeamService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "팀 만들기", description = "이름 1~30자. 만든 사람이 첫 팀원이고 서버가 초대 코드(8자)를 만든다. 이미 팀이 있으면 409 ALREADY_IN_TEAM.")
	@PostMapping("/api/teams")
	public ResponseEntity<TeamResponse> create(Authentication auth, @Valid @RequestBody TeamRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.create(currentUser.requireId(auth), request.name()));
	}

	@Operation(summary = "초대 코드로 팀에 합류", description = "없는 코드 404 INVITE_CODE_NOT_FOUND, 이미 팀 있음 409 ALREADY_IN_TEAM, 정원(10명) 초과 409 TEAM_FULL. 코드는 소문자도 받는다.")
	@PostMapping("/api/teams/join")
	public TeamResponse join(Authentication auth, @Valid @RequestBody JoinRequest request) {
		return service.join(currentUser.requireId(auth), request.inviteCode());
	}

	@Operation(summary = "내 팀", description = "팀 이름·초대 코드·팀원 닉네임. 팀이 없으면 200 과 빈 본문(JSON 이 아니다)이다 (화면이 팀 만들기·합류를 보인다). 이 API 만 그렇고 공유·공유 목록 등 다른 팀 API 는 팀이 없으면 404 NOT_IN_TEAM 이다.")
	@GetMapping("/api/teams/me")
	public TeamResponse me(Authentication auth) {
		return service.me(currentUser.requireId(auth));
	}

	@Operation(summary = "팀 나가기", description = "내 공유는 모두 취소되고 내가 쓴 피드백은 남는다. 마지막 팀원이면 팀·공유·피드백을 지운다. 이미 팀이 없어도 204.")
	@DeleteMapping("/api/teams/me/membership")
	public ResponseEntity<Void> leave(Authentication auth) {
		service.leave(currentUser.requireId(auth));
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "내 경험을 팀에 공유", description = "내 팀이 없으면 404 NOT_IN_TEAM, 남의 경험 404 EXPERIENCE_NOT_FOUND, 이미 공유 중 409 ALREADY_SHARED.")
	@PostMapping("/api/teams/me/shares")
	public ResponseEntity<ShareResponse> share(Authentication auth, @Valid @RequestBody ShareRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.share(currentUser.requireId(auth), request.experienceId()));
	}

	@Operation(summary = "팀 공유 끄기", description = "이미 꺼져 있어도 204. 남의 경험은 404 EXPERIENCE_NOT_FOUND.")
	@DeleteMapping("/api/teams/me/shares/{experienceId}")
	public ResponseEntity<Void> unshare(Authentication auth, @PathVariable long experienceId) {
		service.unshare(currentUser.requireId(auth), experienceId);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "내 팀에 공유된 경험 목록", description = "한 일·날짜·종류·역량 태그·피드백 수만. 체크아웃·결과물 링크는 없다. 최근 공유 순, size 1~50(기본 20).")
	@GetMapping("/api/teams/me/shares")
	public PageResponse<SharedItem> shares(Authentication auth, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		return service.shares(currentUser.requireId(auth), page, size);
	}

}
