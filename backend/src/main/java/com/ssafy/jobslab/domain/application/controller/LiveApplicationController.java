package com.ssafy.jobslab.domain.application.controller;

import java.net.URI;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationItem;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.LiveCopy;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.PutRequest;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.Saved;
import com.ssafy.jobslab.domain.application.service.LiveApplicationService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 실시간 공공기관 공고의 지원 상태. 모두 회원 전용이고, 값·오류 규칙은 등록 공고의 지원 상태(ApplicationController)와 같다. */
@Tag(name = "지원 상태")
@RestController
@RequestMapping("/api/postings/live/{livePostingId:\\d+}/application")
public class LiveApplicationController {

	private final LiveApplicationService service;
	private final CurrentUser currentUser;

	public LiveApplicationController(LiveApplicationService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "이 실시간 공고의 내 지원 상태", description = "없으면 404 APPLICATION_NOT_FOUND. 공고가 목록에서 빠진 뒤에도 남긴 기록은 읽힌다.")
	@GetMapping
	public ApplicationItem get(Authentication auth, @PathVariable long livePostingId) {
		return service.get(currentUser.requireId(auth), livePostingId);
	}

	@Operation(summary = "실시간 공고 지원 상태 저장(없으면 만들고 있으면 바꿈)",
			description = "본문과 오류 코드는 등록 공고와 같다. 처음 남길 때 서버가 받아 둔 공고 내용(없으면 내 관심 공고 사본)을 복사해 둔다. "
					+ "둘 다 없으면 404 LIVE_POSTING_NOT_FOUND, 목록을 한 번도 받지 못했으면 503 LIVE_POSTINGS_UNAVAILABLE.")
	@PutMapping
	public ResponseEntity<ApplicationItem> put(Authentication auth, @PathVariable long livePostingId, @Valid @RequestBody PutRequest request) {
		long user = currentUser.requireId(auth);
		// 외부 목록을 새로 받아야 할 수 있어 트랜잭션(회원 잠금) 전에 공고를 찾는다.
		LiveCopy copy = service.prepare(user, livePostingId, request);
		Saved saved = service.put(user, livePostingId, request, copy);
		if (saved.created()) {
			return ResponseEntity.created(URI.create("/api/postings/live/" + livePostingId + "/application")).body(saved.application());
		}
		return ResponseEntity.ok(saved.application());
	}

	@Operation(summary = "실시간 공고 지원 상태 지우기", description = "이미 없어도 204 다.")
	@DeleteMapping
	public ResponseEntity<Void> delete(Authentication auth, @PathVariable long livePostingId) {
		service.delete(currentUser.requireId(auth), livePostingId);
		return ResponseEntity.noContent().build();
	}

}
