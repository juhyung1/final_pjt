package com.ssafy.jobslab.domain.github.controller;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.AddRequest;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkItem;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkListResponse;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.MyGithubLinksResponse;
import com.ssafy.jobslab.domain.github.service.GithubLinkService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL16a 경험 기록의 GitHub 근거 링크 (WD-01). 모두 회원 전용(SecurityConfig 의 /api/** authenticated)이고 변경 요청은 CSRF 가 필요하다.
 * 남의 경험·남의 링크는 404 로 존재를 숨긴다. 링크는 S-08 에 표시만 하고 분석 점수·AI 브리핑에는 쓰지 않는다.
 */
@Tag(name = "GitHub 근거 링크")
@RestController
public class GithubLinkController {

	private final GithubLinkService service;
	private final CurrentUser currentUser;

	public GithubLinkController(GithubLinkService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "경험의 GitHub 링크 목록", description = "붙인 순서. kind 는 REPO·PR, number 는 PR 일 때만 있다. 남의 경험·없는 경험은 404 EXPERIENCE_NOT_FOUND.")
	@GetMapping("/api/experiences/{id}/github-links")
	public GithubLinkListResponse list(Authentication auth, @PathVariable long id) {
		return service.list(currentUser.requireId(auth), id);
	}

	@Operation(summary = "내 GitHub 링크 모음", description = "내 모든 경험에 붙인 링크를 최근에 붙인 순으로 준다. 같은 주소가 여러 경험에 있으면 경험마다 한 건이다.")
	@GetMapping("/api/github-links")
	public MyGithubLinksResponse mine(Authentication auth) {
		return service.listMine(currentUser.requireId(auth));
	}

	@Operation(summary = "GitHub 링크 붙이기", description = "https://github.com/{owner}/{repo} 또는 .../pull/{번호} 만 받고 끝의 /·.git·쿼리·조각은 지운 주소를 저장한다. "
			+ "서버는 주소를 열지 않는다. 규칙 밖 주소 400 INVALID_GITHUB_URL, 남의 경험 404 EXPERIENCE_NOT_FOUND, "
			+ "같은 주소 409 ALREADY_LINKED, 경험당 10개 409 LINK_LIMIT.")
	@PostMapping("/api/experiences/{id}/github-links")
	public ResponseEntity<GithubLinkItem> add(Authentication auth, @PathVariable long id, @Valid @RequestBody AddRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.add(currentUser.requireId(auth), id, request));
	}

	@Operation(summary = "GitHub 링크 떼기", description = "남의 링크·없는 링크는 404 GITHUB_LINK_NOT_FOUND.")
	@DeleteMapping("/api/github-links/{id}")
	public ResponseEntity<Void> remove(Authentication auth, @PathVariable long id) {
		service.remove(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

}
