package com.ssafy.jobslab.domain.posting;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import com.ssafy.jobslab.domain.posting.dto.SavedScrap;
import com.ssafy.jobslab.domain.posting.service.LiveScrapService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 관심 공고 화면·홈·마이페이지가 쓰는 합친 목록(등록 공고 + 실시간 공공기관 공고), 저장한 때 최신순. 로그인 필수.
 * /api/scraps 는 등록 공고만 돌려주는 그대로다(postingId 를 job_posting 번호로 쓰는 곳이 있다).
 */
@RestController
@RequestMapping("/api/saved-postings")
public class SavedPostingController {

	private final LiveScrapService liveScraps;
	private final CurrentUser currentUser;

	public SavedPostingController(LiveScrapService liveScraps, CurrentUser currentUser) {
		this.liveScraps = liveScraps;
		this.currentUser = currentUser;
	}

	@GetMapping
	public PageResponse<SavedScrap> list(Authentication auth, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		long user = currentUser.requireId(auth);
		if (page < 0 || size < 1 || size > 50 || (long) page * size > Integer.MAX_VALUE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "페이지를 확인해 주세요.");
		}
		return liveScraps.list(user, page, size);
	}

}
