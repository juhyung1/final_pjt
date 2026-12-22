package com.ssafy.jobslab.domain.posting;

import java.net.URI;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import com.ssafy.jobslab.domain.posting.dto.SavedScrap;
import com.ssafy.jobslab.domain.posting.service.LiveScrapService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.client.publicdata.PublicRecruitment;

/** 실시간 공공기관 공고의 관심 저장 (로그인 필수). 등록 공고는 {@link ScrapController}. */
@RestController
@RequestMapping("/api/live-scraps")
public class LiveScrapController {

	/** reason·note 는 안 보내도 된다(12/22 하트 저장). 안 보낸 reason 은 빈 글자로 저장한다. */
	public record Create(@NotNull @Positive Long livePostingId, @Size(max = 50) String reason,
			@Size(max = 500) String note) {
	}

	public record Edit(@NotBlank @Size(max = 50) String reason, @Size(max = 500) String note) {
	}

	private final LiveScrapService liveScraps;
	private final CurrentUser currentUser;

	public LiveScrapController(LiveScrapService liveScraps, CurrentUser currentUser) {
		this.liveScraps = liveScraps;
		this.currentUser = currentUser;
	}

	@PostMapping
	public ResponseEntity<SavedScrap> create(Authentication auth, @Valid @RequestBody Create request) {
		long user = currentUser.requireId(auth);
		// 외부 목록을 새로 받아야 할 수 있어 트랜잭션(회원 잠금) 전에 찾는다.
		PublicRecruitment posting = liveScraps.requireListed(request.livePostingId());
		SavedScrap saved = liveScraps.create(user, posting, request.reason(), request.note());
		return ResponseEntity.created(URI.create("/api/live-scraps/" + saved.id())).body(saved);
	}

	@PatchMapping("/{id}")
	public SavedScrap update(Authentication auth, @PathVariable long id, @Valid @RequestBody Edit request) {
		return liveScraps.update(currentUser.requireId(auth), id, request.reason(), request.note());
	}

	@DeleteMapping("/{id}")
	public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
		liveScraps.delete(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

}
