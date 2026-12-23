package com.ssafy.jobslab.domain.coverletter.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.CoverLetter;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.Item;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.SaveRequest;
import com.ssafy.jobslab.domain.coverletter.service.CoverLetterService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** 내가 쓴 자소서 (WT-07, 12/23). 회원 전용이고 늘 로그인한 사람의 글만 다룬다. AI 초안·첨삭 요청은 /api/ai-jobs 그대로다. */
@Tag(name = "자소서")
@RestController
@RequestMapping("/api/cover-letters")
public class CoverLetterController {

	private final CoverLetterService service;
	private final CurrentUser currentUser;

	public CoverLetterController(CoverLetterService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "내 자소서 목록", description = "공고마다 한 줄, 최근 순. status 는 WRITING·FINISHED·AI_ONLY(저장한 글 없이 AI 결과만 있음, aiJobId 로 연다).")
	@GetMapping
	public List<Item> list(Authentication auth) {
		return service.list(currentUser.requireId(auth));
	}

	@Operation(summary = "이 공고에 저장한 자소서", description = "없으면 404 COVER_LETTER_NOT_FOUND.")
	@GetMapping("/{postingId:\\d+}")
	public CoverLetter get(Authentication auth, @PathVariable long postingId) {
		return service.get(currentUser.requireId(auth), postingId);
	}

	@Operation(summary = "자소서 저장(없으면 만들고 있으면 바꿈)", description = "baseVersion 은 화면이 읽었던 version(처음이면 0). 다르면 409 COVER_LETTER_CONFLICT. "
			+ "400 COVER_LETTER_INVALID·COVER_LETTER_EMPTY, 없는 공고 404 POSTING_NOT_FOUND.")
	@PutMapping("/{postingId:\\d+}")
	public CoverLetter save(Authentication auth, @PathVariable long postingId, @RequestBody SaveRequest request) {
		return service.save(currentUser.requireId(auth), postingId, request);
	}

	@Operation(summary = "자소서 지우기", description = "이미 없어도 204. AI 결과는 남아 목록에 AI_ONLY 로 보일 수 있다.")
	@DeleteMapping("/{postingId:\\d+}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	public void delete(Authentication auth, @PathVariable long postingId) {
		service.delete(currentUser.requireId(auth), postingId);
	}

}
