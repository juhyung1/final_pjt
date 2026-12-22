package com.ssafy.jobslab.domain.community.service;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.community.dto.PostDtos;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ActivityCounts;
import com.ssafy.jobslab.domain.community.dto.PostDtos.Author;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentLock;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentPage;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentResponse;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentRow;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentWrite;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostDetail;
import com.ssafy.jobslab.domain.community.dto.PostDtos.LikeResult;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostItem;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ReportRequest;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ReportResult;
import com.ssafy.jobslab.domain.community.dto.PostDtos.ScrapResult;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostLock;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostRequest;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostRow;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostWrite;
import com.ssafy.jobslab.domain.community.mapper.PostMapper;
import com.ssafy.jobslab.domain.notification.event.PostCommentedEvent;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * F1314·F1315 게시판·댓글·직무별 후기 (W3-02).
 * <p>
 * 작성자 본인 확인은 여기서 한다. SecurityConfig 는 "로그인했는지"만 거르고(GET /api/posts/** 공개, 나머지 회원),
 * "이 글의 작성자인지"는 글 행을 FOR UPDATE 로 잠근 뒤 author_id 와 요청자 id 를 비교한다.
 * 남의 글·댓글은 403 NOT_AUTHOR 다. 글이 공개라 존재를 숨길 이유가 없다(명세 1.4: 404 는 남의 "비공개" 자원).
 * <p>
 * 비공개(visibility != PUBLIC) 글은 작성자에게만 보이고, 남에게는 404 로 숨긴다.
 * <p>
 * 잠금 순서: users 행(실험 연결·댓글 작성) → post 행 → comment 행. 거꾸로 잡는 곳이 없어 교착이 생기지 않는다.
 */
@Service
@Transactional
public class PostService {

	public static final int MAX_PAGE_SIZE = 50;
	public static final int MAX_KEYWORD = 50;
	/** 게시글 목록 정렬 (12/22): 최신순(기본)·조회수순·좋아요순. 값 모양은 공고 목록(PostingService)과 같다. */
	public static final String SORT_LATEST = "latest";
	public static final String SORT_VIEWS = "views";
	public static final String SORT_LIKES = "likes";
	private static final Set<String> SORTS = Set.of(SORT_LATEST, SORT_VIEWS, SORT_LIKES);
	/** 검색 범위: 제목+본문(기본)·제목만. */
	public static final String SEARCH_TITLE = "title";
	public static final List<String> SEARCH_INS = List.of("title_body", SEARCH_TITLE);
	/** 커뮤니티 사이드바 인기글 (12/21 QA): 최근 며칠 안에 쓴 글에서, 몇 개까지. */
	public static final int POPULAR_DAYS = 7;
	public static final int POPULAR_LIMIT = 3;
	/** 내 활동 종류 (12/21 QA): 내가 쓴 글·좋아요한 글·댓글 단 글·스크랩한 글. */
	public static final List<String> ACTIVITY_TYPES = List.of("WRITTEN", "LIKED", "COMMENTED", "SCRAPPED");
	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

	private final PostMapper mapper;
	private final AnalysisInputLock userLock;
	private final ApplicationEventPublisher events;

	public PostService(PostMapper mapper, AnalysisInputLock userLock, ApplicationEventPublisher events) {
		this.mapper = mapper;
		this.userLock = userLock;
		this.events = events;
	}

	@Transactional(readOnly = true)
	public PageResponse<PostItem> list(Long viewerId, String boardType, Long jobRoleId, boolean noJobRole, String keyword, String searchIn, String sort, int page, int size) {
		checkPage(page, size);
		if (boardType != null && !boardType.isEmpty()) {
			checkBoardType(boardType);
		} else {
			boardType = null;
		}
		String trimmed = keyword == null ? "" : keyword.trim();
		if (trimmed.length() > MAX_KEYWORD) {
			throw badRequest("INVALID_KEYWORD", "검색어는 " + MAX_KEYWORD + "자 이하로 주세요.");
		}
		String like = trimmed.isEmpty() ? null : escapeLike(trimmed);
		if (searchIn != null && !searchIn.isEmpty() && !SEARCH_INS.contains(searchIn)) {
			throw badRequest("INVALID_SEARCH_IN", "searchIn 은 title_body·title 중 하나로 주세요.");
		}
		boolean titleOnly = SEARCH_TITLE.equals(searchIn);
		if (sort == null || sort.isEmpty()) {
			sort = SORT_LATEST;
		} else if (!SORTS.contains(sort)) {
			throw badRequest("INVALID_SORT", "sort 는 latest·views·likes 중 하나로 주세요.");
		}
		var content = mapper.findPosts(boardType, jobRoleId, noJobRole, like, titleOnly, sort, page * size, size, viewerId).stream()
				.map(r -> new PostItem(r.id(), r.boardType(), r.jobRoleId(), r.jobRoleName(), r.title(), r.anonymous(),
						author(r), r.commentCount(), r.createdAt(), r.viewCount(), r.likeCount(), r.likedByMe(), r.scrappedByMe(),
						r.pinned()))
				.toList();
		return new PageResponse<>(content, page, size, mapper.countPosts(boardType, jobRoleId, noJobRole, like, titleOnly));
	}

	/**
	 * 커뮤니티 사이드바 인기글 (12/21 QA). 최근 7일 안에 쓴 공개 글 중 좋아요를 1개 이상 받은 글을
	 * 좋아요 많은 순(같으면 조회수·최신순)으로 3개까지. 좋아요가 없는 글은 넣지 않는다(빈 목록이면 화면이 안내를 보인다).
	 * 7일은 서울 시각 기준이다(NotificationScheduler 와 같다). viewerId 는 비로그인이면 null.
	 */
	@Transactional(readOnly = true)
	public List<PostItem> popular(Long viewerId) {
		LocalDateTime since = LocalDateTime.now(SEOUL).minusDays(POPULAR_DAYS);
		return mapper.findPopularPosts(since, POPULAR_LIMIT, viewerId).stream().map(PostService::item).toList();
	}

	/** 내 활동 글 목록 (12/21 QA). type 은 {@link #ACTIVITY_TYPES} 중 하나(빠지면 null, 같은 400), 최신 글순. */
	@Transactional(readOnly = true)
	public PageResponse<PostItem> activity(long userId, String type, int page, int size) {
		checkPage(page, size);
		if (type == null || !ACTIVITY_TYPES.contains(type)) { // List.of 는 contains(null) 에서 NPE
			throw badRequest("INVALID_ACTIVITY_TYPE", "type 은 WRITTEN·LIKED·COMMENTED·SCRAPPED 중 하나로 주세요.");
		}
		var content = mapper.findActivityPosts(userId, type, page * size, size).stream().map(PostService::item).toList();
		return new PageResponse<>(content, page, size, mapper.countActivityPosts(userId, type));
	}

	/** 내 활동 수 (12/21 QA). 목록과 같은 조건으로 센다. */
	@Transactional(readOnly = true)
	public ActivityCounts activityCounts(long userId) {
		return new ActivityCounts(mapper.countActivityPosts(userId, "WRITTEN"), mapper.countActivityPosts(userId, "LIKED"),
				mapper.countActivityPosts(userId, "COMMENTED"), mapper.countActivityPosts(userId, "SCRAPPED"));
	}

	/** viewerId 는 비로그인이면 null. */
	@Transactional(readOnly = true)
	public PostDetail get(Long viewerId, long id) {
		PostRow r = visibleRow(viewerId, id);
		return new PostDetail(r.id(), r.boardType(), r.jobRoleId(), r.jobRoleName(), r.experimentId(), r.title(),
				r.body(), r.anonymous(), author(r), viewerId != null && viewerId == r.authorId(), r.commentCount(),
				r.createdAt(), r.updatedAt(), r.viewCount(), r.likeCount(), r.likedByMe(), r.scrappedByMe(), r.pinned(),
				mapper.countScraps(id));
	}

	/**
	 * 상세 화면 조회(GET /api/posts/{id}). 조회수 규칙: 글이 보이는 사람이 열면 +1, 단 작성자 본인이 열면 올리지 않는다.
	 * 같은 사람이 반복해서 열어도 매번 +1 이다(회원별 중복 기록 표를 두지 않는 가장 단순한 규칙, 새로고침으로 늘릴 수 있는 한계는 문서에 적었다).
	 * 응답에는 올라간 값이 들어간다. 글 작성·수정 직후의 get() 은 조회로 치지 않는다.
	 */
	public PostDetail view(Long viewerId, long id) {
		PostRow r = visibleRow(viewerId, id); // 없는 글·남의 비공개 글은 여기서 404 (조회수도 오르지 않는다)
		if (viewerId == null || viewerId != r.authorId()) {
			mapper.incrementViewCount(id);
		}
		return get(viewerId, id);
	}

	/** 좋아요 토글: 이미 눌렀으면 취소, 아니면 추가. 글 행을 잠가 같은 글의 동시 토글을 한 줄로 세운다. */
	public LikeResult toggleLike(long userId, long postId) {
		lockVisiblePost(userId, postId);
		boolean liked = mapper.deleteLike(postId, userId) == 0;
		if (liked) {
			mapper.insertLike(postId, userId);
		}
		return new LikeResult(liked, mapper.countLikes(postId));
	}

	/** 글 스크랩 토글(공고 scrap 과 별개). */
	public ScrapResult toggleScrap(long userId, long postId) {
		lockVisiblePost(userId, postId);
		boolean scrapped = mapper.deleteScrap(postId, userId) == 0;
		if (scrapped) {
			mapper.insertScrap(postId, userId);
		}
		return new ScrapResult(scrapped, mapper.countScraps(postId));
	}

	/** 글 신고: 사유 코드 + 선택 메모, 1인 1회, 본인 글 불가. 기록만 하고 글은 숨기지 않는다(운영자 처리는 다음 단계). */
	public ReportResult report(long userId, long postId, ReportRequest request) {
		if (!PostDtos.REPORT_REASONS.contains(request.reason())) {
			throw badRequest("INVALID_REPORT_REASON", "신고 사유는 SPAM·ABUSE·SEXUAL·PRIVACY·OTHER 중 하나로 주세요.");
		}
		String memo = request.memo() == null || request.memo().isBlank() ? null : request.memo().strip();
		PostLock post = lockVisiblePost(userId, postId);
		if (post.authorId() == userId) {
			throw new ApiException(HttpStatus.FORBIDDEN, "CANNOT_REPORT_OWN_POST", "내 글은 신고할 수 없어요.");
		}
		if (mapper.countReport(postId, userId) > 0) {
			throw new ApiException(HttpStatus.CONFLICT, "ALREADY_REPORTED", "이미 신고한 글이에요.");
		}
		mapper.insertReport(postId, userId, post.authorId(), request.reason(), memo);
		return new ReportResult(true);
	}

	/** 잠금 순서 users → post (addComment 와 같음). 없거나 남의 비공개 글이면 404. */
	private PostLock lockVisiblePost(long userId, long postId) {
		userLock.lock(userId);
		PostLock post = mapper.lockPost(postId).orElseThrow(PostService::postNotFound);
		if (!post.visibleTo(userId)) {
			throw postNotFound();
		}
		return post;
	}

	public PostDetail create(long userId, PostRequest request) {
		return create(userId, request, false);
	}

	/** admin 은 요청한 사람이 운영자(ROLE_ADMIN)인지. 운영자만 pinned=true(상단 고정)를 보낼 수 있다. */
	public PostDetail create(long userId, PostRequest request, boolean admin) {
		checkPin(request, admin);
		PostWrite write = validate(userId, request);
		mapper.insertPost(write);
		return get(userId, write.getId());
	}

	public PostDetail update(long userId, long id, PostRequest request) {
		return update(userId, id, request, false);
	}

	public PostDetail update(long userId, long id, PostRequest request, boolean admin) {
		if (request.experimentId() != null) {
			userLock.lock(userId); // 잠금 순서(users → post)를 지키려고 글보다 먼저 잡는다
		}
		lockOwnPost(userId, id); // 남의 글이면 입력 검사보다 먼저 403
		checkPin(request, admin);
		PostWrite write = validate(userId, request);
		write.setId(id);
		mapper.updatePost(write);
		return get(userId, id);
	}

	/** 댓글을 먼저 지우고 글을 지운다. 연결된 실험은 지우지 않는다(연결만 사라져 실험 삭제가 가능해진다). */
	public void delete(long userId, long id) {
		lockOwnPost(userId, id);
		// 답글 → 원댓글 순서(FK). 답글이 원댓글을 가리키므로 답글을 먼저 지운다.
		mapper.deleteRepliesByPost(id);
		mapper.deleteCommentsByPost(id);
		// 좋아요·스크랩도 FK 라 글보다 먼저 지운다. 글·댓글의 신고 기록은 지우지 않는다(12/21 결정: 글쓴이가 지워도 남긴다).
		mapper.deleteLikesByPost(id);
		mapper.deleteScrapsByPost(id);
		mapper.deletePost(id);
	}

	@Transactional(readOnly = true)
	public CommentPage comments(Long viewerId, long postId, int page, int size) {
		checkPage(page, size);
		visibleRow(viewerId, postId);
		var content = mapper.findComments(postId, page * size, size).stream().map(c -> comment(viewerId, c)).toList();
		return new CommentPage(content, page, size, mapper.countComments(postId), mapper.countVisibleComments(postId));
	}

	public CommentResponse addComment(long userId, long postId, String body) {
		return addComment(userId, postId, body, null);
	}

	/**
	 * 댓글·답글 작성. parentId 가 있으면 답글이다(1단계): 답글에 단 답글은 그 원댓글로 바꿔 저장한다.
	 * 삭제된 원댓글에 남아 있는 답글에는 계속 답할 수 있다(원댓글이 지워져도 대화는 이어진다).
	 * 단 댓글이 다른 글의 것이거나 없으면 404 COMMENT_NOT_FOUND, 삭제된 원댓글이면 409 COMMENT_DELETED.
	 */
	public CommentResponse addComment(long userId, long postId, String body, Long parentId) {
		// 잠금 순서 users → post (update 와 같음). comment INSERT 는 FK 확인으로 users 행을 공유 잠금하므로,
		// post 를 먼저 잡으면 같은 작성자의 글 수정(users → post)과 교착이 생긴다.
		userLock.lock(userId);
		// 글 행을 잠가 둔다. 글 삭제와 겹치면 삭제가 끝날 때까지 기다렸다가 404 가 된다(FK 오류 500 이 아니라).
		// 같은 글의 답글 작성·댓글 삭제도 이 잠금으로 한 줄로 선다(원댓글이 지워지는 중에 답글이 붙지 않게).
		PostLock post = mapper.lockPost(postId).orElseThrow(PostService::postNotFound);
		if (!post.visibleTo(userId)) {
			throw postNotFound();
		}
		Long rootId = null;
		Long replyToUserId = null;
		if (parentId != null) {
			CommentLock parent = mapper.lockComment(parentId).filter(c -> c.postId() == postId)
					.orElseThrow(PostService::commentNotFound);
			if (parent.deleted()) {
				throw new ApiException(HttpStatus.CONFLICT, "COMMENT_DELETED", "삭제된 댓글에는 답글을 달 수 없어요.");
			}
			rootId = parent.parentId() != null ? parent.parentId() : parentId;
			// 답글끼리는 한 묶음에 나란히 보여 누구에게 한 말인지 알 수 없다. 상대를 남겨 화면이 "@닉네임"을 붙인다.
			replyToUserId = parent.parentId() != null ? parent.authorId() : null;
		}
		CommentWrite write = new CommentWrite(postId, userId, body, rootId, replyToUserId);
		mapper.insertComment(write);
		CommentRow row = mapper.findComment(write.getId()).orElseThrow();
		events.publishEvent(new PostCommentedEvent(write.getId(), postId, userId, rootId, row.anonymousPostAuthor()));
		return comment(userId, row);
	}

	public CommentResponse updateComment(long userId, long id, String body) {
		lockOwnComment(userId, id);
		mapper.updateComment(id, body);
		return comment(userId, mapper.findComment(id).orElseThrow());
	}

	/**
	 * 댓글 삭제. 답글이 달린 원댓글은 "삭제된 댓글"로 자리만 남기고(soft delete), 나머지는 행을 지운다.
	 * 답글을 지워 삭제된 원댓글에 답글이 하나도 남지 않으면 그 원댓글 행도 지운다. 신고 기록은 지우지 않는다(12/21 결정).
	 * READ_COMMITTED: 글 번호를 찾는 첫 조회가 잠금보다 먼저라, MySQL 기본 REPEATABLE READ 에서는 잠금을 기다리는 동안
	 * 커밋된 답글을 답글 수 조회가 보지 못한다(원댓글 행을 지우려다 FK 오류가 난다).
	 */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void deleteComment(long userId, long id) {
		CommentLock target = lockOwnComment(userId, id);
		if (target.parentId() == null) {
			if (mapper.countReplies(id) > 0) {
				mapper.softDeleteComment(id);
			} else {
				mapper.deleteComment(id);
			}
			return;
		}
		mapper.deleteComment(id);
		long rootId = target.parentId();
		boolean rootDeleted = mapper.lockComment(rootId).map(CommentLock::deleted).orElse(false);
		if (rootDeleted && mapper.countReplies(rootId) == 0) {
			mapper.deleteComment(rootId);
		}
	}

	/** 댓글·답글 신고: 글 신고와 같은 사유·메모 규칙, 1인 1회, 내 댓글·삭제된 댓글 불가. 기록만 하고 숨기지 않는다. 격리 수준은 deleteComment 와 같은 이유다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public ReportResult reportComment(long userId, long commentId, ReportRequest request) {
		if (!PostDtos.REPORT_REASONS.contains(request.reason())) {
			throw badRequest("INVALID_REPORT_REASON", "신고 사유는 SPAM·ABUSE·SEXUAL·PRIVACY·OTHER 중 하나로 주세요.");
		}
		String memo = request.memo() == null || request.memo().isBlank() ? null : request.memo().strip();
		long postId = mapper.findCommentRef(commentId).orElseThrow(PostService::commentNotFound).postId();
		// 남의 비공개 글의 댓글이면 없는 댓글과 같은 오류를 준다(댓글 번호로 비공개 글이 있는지 알아낼 수 없게).
		userLock.lock(userId); // 잠금 순서 users → post
		mapper.lockPost(postId).filter(p -> p.visibleTo(userId)).orElseThrow(PostService::commentNotFound);
		CommentLock comment = mapper.lockComment(commentId).filter(c -> !c.deleted())
				.orElseThrow(PostService::commentNotFound);
		if (comment.authorId() == userId) {
			throw new ApiException(HttpStatus.FORBIDDEN, "CANNOT_REPORT_OWN_COMMENT", "내 댓글은 신고할 수 없어요.");
		}
		if (mapper.countCommentReport(commentId, userId) > 0) {
			throw new ApiException(HttpStatus.CONFLICT, "ALREADY_REPORTED", "이미 신고한 댓글이에요.");
		}
		mapper.insertCommentReport(commentId, userId, comment.authorId(), request.reason(), memo);
		return new ReportResult(true);
	}

	/**
	 * 게시판·직무·실험 규칙. 직무는 선택이다(null = 직무 무관).
	 * 실험은 본인의 COMPLETED 실험만 연결한다(회고 → 후기 공유).
	 */
	private PostWrite validate(long userId, PostRequest request) {
		if (request.experimentId() != null) {
			// 실험 삭제(ExperimentService.delete)·회원 탈퇴(WithdrawalService)와 같은 users 행 잠금. 다른 읽기보다 먼저 잡는다.
			// 확인과 INSERT 사이에 실험이 지워져 FK 오류가 나거나, 연결 검사를 지난 실험 삭제가 실패하는 일을 막는다.
			userLock.lock(userId);
		}
		checkBoardType(request.boardType());
		if (request.jobRoleId() != null && mapper.countJobRole(request.jobRoleId()) == 0) {
			throw ApiException.notFound("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요.");
		}
		if (request.experimentId() != null) {
			// 잠금 읽기(FOR UPDATE)라 MySQL REPEATABLE READ 에서도 앞선 스냅샷이 아닌 최신 값을 본다.
			String status = mapper.findOwnedExperimentStatus(request.experimentId(), userId)
					.orElseThrow(() -> ApiException.notFound("EXPERIMENT_NOT_FOUND", "실험을 찾을 수 없어요."));
			if (!"COMPLETED".equals(status)) {
				throw new ApiException(HttpStatus.CONFLICT, "EXPERIMENT_NOT_COMPLETED", "회고를 마친 실험만 후기에 연결할 수 있어요.");
			}
		}
		return new PostWrite(userId, request.boardType(), request.jobRoleId(), request.experimentId(),
				request.title().strip(), request.body(),
				// 팀 모집 글은 연락·합류가 목적이라 익명을 받지 않는다(true 로 와도 false 로 저장).
				!"TEAM_RECRUIT".equals(request.boardType()) && Boolean.TRUE.equals(request.anonymous()),
				request.pinned());
	}

	/** 상단 고정(12/21)은 운영자만 켠다. 일반 회원이 false·null 을 보내는 것은 그대로 받는다(고정된 글이 없으니 바뀌는 것이 없다). */
	private static void checkPin(PostRequest request, boolean admin) {
		if (Boolean.TRUE.equals(request.pinned()) && !admin) {
			throw new ApiException(HttpStatus.FORBIDDEN, "PIN_ADMIN_ONLY", "상단 고정은 운영자만 할 수 있어요.");
		}
	}

	private void lockOwnPost(long userId, long id) {
		PostLock post = mapper.lockPost(id).orElseThrow(PostService::postNotFound);
		if (!post.visibleTo(userId)) {
			throw postNotFound(); // 남의 비공개 글은 존재를 숨긴다(명세 1.4)
		}
		if (post.authorId() != userId) {
			throw notAuthor();
		}
	}

	/**
	 * 내 댓글 잠금. 글 행을 먼저 잠가(post → comment) 같은 글의 답글 작성과 순서를 맞춘다.
	 * 없거나 삭제된(자리만 남은) 댓글이면 404, 남의 댓글이면 403.
	 */
	private CommentLock lockOwnComment(long userId, long id) {
		long postId = mapper.findCommentRef(id).orElseThrow(PostService::commentNotFound).postId();
		mapper.lockPost(postId);
		CommentLock comment = mapper.lockComment(id).filter(c -> !c.deleted()).orElseThrow(PostService::commentNotFound);
		if (comment.authorId() != userId) {
			throw notAuthor();
		}
		return comment;
	}

	/** 비공개 글은 작성자에게만 보인다. 남에게는 없는 글과 같은 404. */
	private PostRow visibleRow(Long viewerId, long id) {
		PostRow r = mapper.findPost(id, viewerId).orElseThrow(PostService::postNotFound);
		if (!PostDtos.PUBLIC.equals(r.visibility()) && (viewerId == null || viewerId != r.authorId())) {
			throw postNotFound();
		}
		return r;
	}

	/** 목록 한 줄 (인기글·내 활동). 게시판 목록(list)과 같은 모양이다. */
	private static PostItem item(PostRow r) {
		return new PostItem(r.id(), r.boardType(), r.jobRoleId(), r.jobRoleName(), r.title(), r.anonymous(), author(r),
				r.commentCount(), r.createdAt(), r.viewCount(), r.likeCount(), r.likedByMe(), r.scrappedByMe(), r.pinned());
	}

	private static Author author(PostRow r) {
		return Author.of(r.anonymous(), r.authorId(), r.authorNickname(), r.authorRole(), r.authorStatus());
	}

	/** 댓글에는 익명 칸이 없다. 익명 글의 글쓴이가 쓴 댓글만 글과 같이 작성자를 빼고, 대신 글쓴이 댓글임을 알리는 표시(anonymousPostAuthor)를 보낸다 (F1315). 그 밖에는 탈퇴 회원 처리만 한다. */
	/** 삭제된 원댓글은 본문·작성자를 보내지 않는다(자리와 시각만). */
	private static CommentResponse comment(Long viewerId, CommentRow c) {
		if (c.deleted()) {
			return new CommentResponse(c.id(), c.postId(), null, "", false, c.createdAt(), c.updatedAt(), false,
					c.parentId(), true, null);
		}
		return new CommentResponse(c.id(), c.postId(),
				Author.of(c.anonymousPostAuthor(), c.authorId(), c.authorNickname(), c.authorRole(), c.authorStatus()), c.body(),
				viewerId != null && viewerId == c.authorId(), c.createdAt(), c.updatedAt(), c.anonymousPostAuthor(),
				c.parentId(), false, c.replyTo());
	}

	private static void checkBoardType(String boardType) {
		if (!PostDtos.BOARD_TYPES.contains(boardType)) {
			throw badRequest("INVALID_BOARD_TYPE", "boardType 은 REVIEW·MENTOR_QA·FREE·TEAM_RECRUIT 중 하나로 주세요.");
		}
	}

	private static void checkPage(int page, int size) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE || (long) page * size > Integer.MAX_VALUE) {
			throw badRequest("INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
	}

	/** LIKE 패턴 문자(%, _)와 이스케이프 문자(!)를 글자 그대로 찾게 한다. 매퍼는 ESCAPE '!' 를 쓴다. */
	static String escapeLike(String value) {
		return value.replace("!", "!!").replace("%", "!%").replace("_", "!_");
	}

	private static ApiException postNotFound() {
		return ApiException.notFound("POST_NOT_FOUND", "게시글을 찾을 수 없어요.");
	}

	private static ApiException commentNotFound() {
		return ApiException.notFound("COMMENT_NOT_FOUND", "댓글을 찾을 수 없어요.");
	}

	private static ApiException notAuthor() {
		return new ApiException(HttpStatus.FORBIDDEN, "NOT_AUTHOR", "작성자만 고치거나 지울 수 있어요.");
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

}
