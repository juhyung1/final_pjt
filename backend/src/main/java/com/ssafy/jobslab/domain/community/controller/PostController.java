package com.ssafy.jobslab.domain.community.controller;

import java.net.URI;
import java.util.List;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.community.dto.PostDtos.ActivityCounts;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentPage;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentRequest;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentResponse;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostDetail;
import com.ssafy.jobslab.domain.community.dto.PostDtos.LikeResult;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostItem;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ReportRequest;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ReportResult;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ScrapResult;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostRequest;
import com.ssafy.jobslab.domain.community.service.PostService;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * F1314·F1315 게시판·댓글 (W3-02). GET /api/posts/** 는 공개(SecurityConfig), 나머지는 회원 + CSRF.
 * 작성자 본인 확인은 PostService 가 한다.
 */
@Tag(name = "커뮤니티")
@RestController
public class PostController {

	private final PostService service;
	private final CurrentUser currentUser;

	public PostController(PostService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "게시글 목록·검색 (공개)", description = "boardType(REVIEW·MENTOR_QA·FREE·TEAM_RECRUIT)·jobRoleId(또는 noJobRole=true 면 직무 없는 글만)로 거르고 keyword 로 부분 검색. searchIn 은 title_body(기본, 제목+본문)·title(제목만)·body(본문만), 그 밖은 400 INVALID_SEARCH_IN. sort 는 latest(기본, 최신순)·views(조회수순)·likes(좋아요순), 그 밖은 400 INVALID_SORT. 상단 고정 글은 어떤 정렬이든 맨 위이고 값이 같으면 최신순. size 1~50(기본 20).")
	@GetMapping("/api/posts")
	public PageResponse<PostItem> list(Authentication auth, @RequestParam(required = false) String boardType,
			@RequestParam(required = false) Long jobRoleId, @RequestParam(defaultValue = "false") boolean noJobRole,
			@RequestParam(required = false) String keyword, @RequestParam(required = false) String searchIn,
			@RequestParam(required = false) String sort,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return service.list(viewer(auth), boardType, jobRoleId, noJobRole, keyword, searchIn, sort, page, size);
	}

	@Operation(summary = "게시글 작성", description = "jobRoleId 는 선택(없으면 직무 무관). experimentId 는 내 COMPLETED 실험만. pinned(상단 고정)는 운영자만 true(아니면 403 PIN_ADMIN_ONLY).")
	@PostMapping("/api/posts")
	public ResponseEntity<PostDetail> create(Authentication auth, @Valid @RequestBody PostRequest request) {
		PostDetail post = service.create(currentUser.requireId(auth), request, isAdmin(auth));
		return ResponseEntity.created(URI.create("/api/posts/" + post.id())).body(post);
	}

	@Operation(summary = "인기글 (공개)", description = "커뮤니티 사이드바(12/21). 최근 7일 안에 쓴 공개 글 중 좋아요를 1개 이상 받은 글을 좋아요 많은 순(같으면 조회수·최신순)으로 3개까지. 목록과 같은 PostItem.")
	@GetMapping("/api/posts/popular")
	public List<PostItem> popular(Authentication auth) {
		return service.popular(viewer(auth));
	}

	@Operation(summary = "내 활동 글 목록 (회원)", description = "커뮤니티 내 활동(12/21). type=WRITTEN(내가 쓴 글)·LIKED(좋아요한 글)·COMMENTED(댓글 단 글)·SCRAPPED(스크랩한 글). 모든 게시판, 최신 글순, size 1~50(기본 20). 남의 비공개 글은 빠진다.")
	@GetMapping("/api/users/me/posts")
	public PageResponse<PostItem> myPosts(Authentication auth, @RequestParam(required = false) String type,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
		return service.activity(currentUser.requireId(auth), type, page, size);
	}

	@Operation(summary = "내 활동 수 (회원)", description = "커뮤니티 사이드바(12/21). 내가 쓴 글·좋아요한 글·댓글 단 글(글 수)·스크랩한 글 수. 내 활동 글 목록과 같은 조건으로 센다.")
	@GetMapping("/api/users/me/post-activity")
	public ActivityCounts myActivity(Authentication auth) {
		return service.activityCounts(currentUser.requireId(auth));
	}

	@Operation(summary = "게시글 상세 (공개)", description = "익명 글은 author 가 null. 탈퇴 회원은 id 없이 \"탈퇴한 사용자\". mine 은 내 글인지. 열 때마다 조회수가 +1 (작성자 본인이 열면 제외).")
	@GetMapping("/api/posts/{id}")
	public PostDetail get(Authentication auth, @PathVariable long id) {
		return service.view(viewer(auth), id);
	}

	@Operation(summary = "좋아요 토글", description = "누르지 않았으면 추가, 눌렀으면 취소. 글당 1인 1회. 응답: liked(토글 뒤 상태), likeCount.")
	@PostMapping("/api/posts/{id}/like")
	public LikeResult like(Authentication auth, @PathVariable long id) {
		return service.toggleLike(currentUser.requireId(auth), id);
	}

	@Operation(summary = "글 스크랩 토글", description = "공고 스크랩과 별개. 응답: scrapped(토글 뒤 상태).")
	@PostMapping("/api/posts/{id}/scrap")
	public ScrapResult scrap(Authentication auth, @PathVariable long id) {
		return service.toggleScrap(currentUser.requireId(auth), id);
	}

	@Operation(summary = "글 신고", description = "reason(SPAM·ABUSE·SEXUAL·PRIVACY·OTHER)+선택 memo. 1인 1회(중복 409), 내 글은 403. 기록만 하고 글은 숨기지 않는다.")
	@PostMapping("/api/posts/{id}/report")
	public ResponseEntity<ReportResult> report(Authentication auth, @PathVariable long id,
			@Valid @RequestBody ReportRequest request) {
		return ResponseEntity.status(201).body(service.report(currentUser.requireId(auth), id, request));
	}

	@Operation(summary = "게시글 수정 (작성자만)", description = "작성과 같은 칸을 모두 보낸다. 남의 글은 403 NOT_AUTHOR. pinned 를 빼면 고정 상태를 그대로 둔다.")
	@PatchMapping("/api/posts/{id}")
	public PostDetail update(Authentication auth, @PathVariable long id, @Valid @RequestBody PostRequest request) {
		return service.update(currentUser.requireId(auth), id, request, isAdmin(auth));
	}

	@Operation(summary = "게시글 삭제 (작성자만)", description = "댓글도 함께 지운다. 연결된 실험은 남는다.")
	@DeleteMapping("/api/posts/{id}")
	public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
		service.delete(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "댓글 목록 (공개)", description = "원댓글 오래된 순, 각 원댓글 바로 뒤에 답글. 삭제된 원댓글(deleted)도 자리로 오고 totalElements 에 든다. 화면에 보일 댓글 수는 visibleElements. size 1~50(기본 50).")
	@GetMapping("/api/posts/{id}/comments")
	public CommentPage comments(Authentication auth, @PathVariable long id,
			@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size) {
		return service.comments(viewer(auth), id, page, size);
	}

	@Operation(summary = "댓글·답글 작성", description = "parentId 를 주면 답글(1단계). 답글에 단 답글은 원댓글로 바꿔 저장한다. 삭제된 원댓글이면 409 COMMENT_DELETED(그 아래 남은 답글에는 달 수 있다).")
	@PostMapping("/api/posts/{id}/comments")
	public ResponseEntity<CommentResponse> addComment(Authentication auth, @PathVariable long id,
			@Valid @RequestBody CommentRequest request) {
		CommentResponse comment = service.addComment(currentUser.requireId(auth), id, request.body(), request.parentId());
		return ResponseEntity.created(URI.create("/api/comments/" + comment.id())).body(comment);
	}

	@Operation(summary = "댓글 수정 (작성자만)")
	@PatchMapping("/api/comments/{id}")
	public CommentResponse updateComment(Authentication auth, @PathVariable long id,
			@Valid @RequestBody CommentRequest request) {
		return service.updateComment(currentUser.requireId(auth), id, request.body());
	}

	@Operation(summary = "댓글·답글 신고", description = "글 신고와 같은 reason·memo. 1인 1회(중복 409), 내 댓글 403, 삭제된 댓글 404.")
	@PostMapping("/api/comments/{id}/report")
	public ResponseEntity<ReportResult> reportComment(Authentication auth, @PathVariable long id,
			@Valid @RequestBody ReportRequest request) {
		return ResponseEntity.status(201).body(service.reportComment(currentUser.requireId(auth), id, request));
	}

	@Operation(summary = "댓글 삭제 (작성자만)", description = "답글이 달린 원댓글은 \"삭제된 댓글\"로 자리만 남는다.")
	@DeleteMapping("/api/comments/{id}")
	public ResponseEntity<Void> deleteComment(Authentication auth, @PathVariable long id) {
		service.deleteComment(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

	/** 공개 조회에서 지금 보는 회원 id. 비로그인·세션이 무효면 null (401 을 내지 않는다, 화면설계서 공통 규칙). */
	/** 운영자(ROLE_ADMIN)인지. 상단 고정만 이 값을 쓴다(ChallengeController.requireAdmin 과 같은 판단). */
	private static boolean isAdmin(Authentication auth) {
		return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
	}

	private Long viewer(Authentication auth) {
		if (auth == null || auth instanceof AnonymousAuthenticationToken || !auth.isAuthenticated()) {
			return null;
		}
		try {
			return currentUser.requireId(auth);
		} catch (ApiException e) {
			return null;
		}
	}

}
