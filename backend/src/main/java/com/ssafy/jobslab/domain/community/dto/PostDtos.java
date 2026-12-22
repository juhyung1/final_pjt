package com.ssafy.jobslab.domain.community.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * API 명세 2.10 게시판·댓글 (F1314·F1315, W3-02) 요청·응답과 DB 행.
 * <p>
 * 작성자는 {@link Author} 한 모양으로 보낸다. 익명 글은 author 를 null 로 보내고(서버에서 뺀다),
 * 탈퇴한 회원은 id 없이 "탈퇴한 사용자"로 보낸다.
 */
public final class PostDtos {

	public static final Set<String> BOARD_TYPES = Set.of("REVIEW", "MENTOR_QA", "FREE", "TEAM_RECRUIT");
	public static final String REVIEW = "REVIEW";
	/** post.visibility. 새 글은 PUBLIC. PRIVATE 글은 작성자에게만 보인다(공개 프로필 UserController 와 같은 경계). */
	public static final String PUBLIC = "PUBLIC";
	public static final int MAX_TITLE = 100;
	public static final int MAX_BODY = 5000;
	public static final int MAX_COMMENT = 1000;
	public static final String WITHDRAWN_NICKNAME = "탈퇴한 사용자";
	/** 익명 글의 글쓴이를 가리킬 때 쓰는 이름 */
	public static final String ANONYMOUS_NICKNAME = "익명";
	/** 글 신고 사유 코드(WT-07). 값 목록은 DB CHECK 없이 서버가 검사한다. */
	public static final Set<String> REPORT_REASONS = Set.of("SPAM", "ABUSE", "SEXUAL", "PRIVACY", "OTHER");
	public static final int MAX_REPORT_MEMO = 500;

	private PostDtos() {
	}

	/**
	 * 글 작성·수정 요청. 수정(PATCH)도 작성 화면과 같은 칸을 모두 보낸다.
	 * 수정 때 jobRoleId·experimentId 를 빼면 연결을 지운다. anonymous 를 빼면 false.
	 * pinned(상단 고정, 12/21)는 운영자만 true 로 보낼 수 있다. 빼면(null) 작성은 고정 안 함, 수정은 지금 상태를 그대로 둔다.
	 */
	public record PostRequest(
			@NotBlank(message = "게시판을 골라 주세요.") String boardType,
			Long jobRoleId,
			Long experimentId,
			@NotBlank(message = "제목을 적어 주세요.") @Size(max = MAX_TITLE) String title,
			@NotBlank(message = "본문을 적어 주세요.") @Size(max = MAX_BODY) String body,
			Boolean anonymous,
			Boolean pinned) {

		public PostRequest(String boardType, Long jobRoleId, Long experimentId, String title, String body, Boolean anonymous) {
			this(boardType, jobRoleId, experimentId, title, body, anonymous, null);
		}
	}

	/** 글 신고 요청. reason 은 {@link #REPORT_REASONS} 중 하나, memo 는 선택(500자 이하). */
	public record ReportRequest(
			@NotBlank(message = "신고 사유를 골라 주세요.") String reason,
			@Size(max = MAX_REPORT_MEMO, message = "메모는 500자 이하로 적어 주세요.") String memo) {
	}

	/** 좋아요 토글 결과: 토글 뒤 내가 눌렀는지와 글의 좋아요 수. */
	public record LikeResult(boolean liked, long likeCount) {
	}

	/** 글 스크랩 토글 결과: 토글 뒤 내가 스크랩했는지와 글의 스크랩 수(12/22 결정으로 공개, 누가 했는지는 내보내지 않는다). */
	public record ScrapResult(boolean scrapped, long scrapCount) {
	}

	public record ReportResult(boolean reported) {
	}

	/** parentId 는 답글일 때 단 댓글 id(작성에서만 쓰고 수정에서는 무시한다). 답글에 단 답글은 서버가 그 원댓글로 바꿔 저장한다. */
	public record CommentRequest(@NotBlank(message = "댓글을 적어 주세요.") @Size(max = MAX_COMMENT) String body,
			Long parentId) {
	}

	/**
	 * 작성자. id 는 프로필(S-04) 링크용이라 탈퇴한 회원이면 null 이다.
	 * mentor 는 멘토 배지(S-24)용으로 role 이 MENTOR 일 때 true.
	 */
	public record Author(Long id, String nickname, boolean mentor, boolean withdrawn) {

		/** 익명 글이면 null. 작성자 정보는 이 메서드를 거쳐서만 응답에 들어간다. */
		public static Author of(boolean anonymous, long id, String nickname, String role, String status) {
			if (anonymous) {
				return null;
			}
			if (!"ACTIVE".equals(status)) {
				return new Author(null, WITHDRAWN_NICKNAME, false, true);
			}
			return new Author(id, nickname, "MENTOR".equals(role), false);
		}

	}

	/** 목록 한 줄 (S-23). */
	public record PostItem(long id, String boardType, Long jobRoleId, String jobRoleName, String title,
			boolean anonymous, Author author, long commentCount, LocalDateTime createdAt,
			long viewCount, long likeCount, boolean likedByMe, boolean scrappedByMe, boolean pinned) {
	}

	/** 글 상세 (S-24, S-25 수정 화면). mine 은 지금 보는 회원이 작성자인지 (수정·삭제 버튼용, 익명 글도 본인에게는 true). */
	public record PostDetail(long id, String boardType, Long jobRoleId, String jobRoleName, Long experimentId,
			String title, String body, boolean anonymous, Author author, boolean mine, long commentCount,
			LocalDateTime createdAt, LocalDateTime updatedAt,
			long viewCount, long likeCount, boolean likedByMe, boolean scrappedByMe, boolean pinned, long scrapCount) {
	}

	/**
	 * anonymousPostAuthor 는 익명 글의 글쓴이가 쓴 댓글이면 true 다. 이때 author 는 null 이고,
	 * 화면은 이 값으로 "글쓴이" 표시를 붙인다 (닉네임·id 는 보내지 않는다).
	 * parentId 는 답글이면 원댓글 id. deleted 는 답글이 남아 있어 자리만 남긴 삭제된 원댓글이다(본문은 빈 값, author 는 null, mine 은 false).
	 * replyTo 는 답글에 단 답글일 때 그 상대의 표시 이름이다(화면의 "@닉네임"). 익명 글의 글쓴이면 "익명", 탈퇴한 회원이면 "탈퇴한 사용자"이고 그 밖에는 null.
	 */
	public record CommentResponse(long id, long postId, Author author, String body, boolean mine,
			LocalDateTime createdAt, LocalDateTime updatedAt, boolean anonymousPostAuthor, Long parentId, boolean deleted,
			String replyTo) {
	}

	/** 댓글 한 쪽. totalElements 는 삭제된 원댓글 자리까지 센 행 수(쪽 계산용), visibleElements 는 그 자리를 뺀 댓글 수(화면 표시용). */
	public record CommentPage(List<CommentResponse> content, int page, int size, long totalElements, long visibleElements) {
	}

	/** post 한 행 + 직무 이름 + 작성자 + 댓글 수. SELECT 칸 순서를 PostMapper.xml 과 맞춘다. 목록은 body 가 null. */
	public record PostRow(long id, String boardType, Long jobRoleId, String jobRoleName, Long experimentId,
			String title, String body, String visibility, boolean anonymous, long authorId, String authorNickname, String authorRole,
			String authorStatus, long commentCount, LocalDateTime createdAt, LocalDateTime updatedAt,
			long viewCount, long likeCount, boolean likedByMe, boolean scrappedByMe, boolean pinned) {
	}

	/** 잠근 글 행의 작성자와 공개 여부. */
	public record PostLock(long authorId, String visibility) {

		public boolean visibleTo(long userId) {
			return PUBLIC.equals(visibility) || authorId == userId;
		}

	}

	/**
	 * comment 한 행 + 작성자. SELECT 칸 순서를 맞춘다.
	 * anonymousPostAuthor 는 익명 글의 글쓴이가 쓴 댓글이면 true (글과 같이 작성자를 숨긴다).
	 */
	public record CommentRow(long id, long postId, long authorId, String authorNickname, String authorRole,
			String authorStatus, String body, LocalDateTime createdAt, LocalDateTime updatedAt,
			boolean anonymousPostAuthor, Long parentId, boolean deleted, String replyToNickname, String replyToStatus,
			boolean replyToAnonymous) {

		/** 답글에 단 답글이면 그 상대의 표시 이름, 아니면 null. 익명 글의 글쓴이 닉네임은 내보내지 않는다. */
		public String replyTo() {
			if (replyToStatus == null) {
				return null;
			}
			if (replyToAnonymous) {
				return ANONYMOUS_NICKNAME;
			}
			return "ACTIVE".equals(replyToStatus) ? replyToNickname : WITHDRAWN_NICKNAME;
		}

	}

	/** 잠근 댓글 한 행(답글·삭제·신고 판단용). parentId 는 원댓글이면 null. */
	public record CommentLock(long postId, Long parentId, long authorId, boolean deleted) {
	}

	/** post INSERT·UPDATE 값. INSERT 후 id 가 채워진다(useGeneratedKeys). */
	public static class PostWrite {
		private Long id;
		private final long authorId;
		private final String boardType;
		private final Long jobRoleId;
		private final Long experimentId;
		private final String title;
		private final String body;
		private final boolean anonymous;
		/** 상단 고정. null 이면 작성은 고정 안 함, 수정은 지금 값을 그대로 둔다. */
		private final Boolean pinned;

		public PostWrite(long authorId, String boardType, Long jobRoleId, Long experimentId, String title,
				String body, boolean anonymous, Boolean pinned) {
			this.authorId = authorId;
			this.boardType = boardType;
			this.jobRoleId = jobRoleId;
			this.experimentId = experimentId;
			this.title = title;
			this.body = body;
			this.anonymous = anonymous;
			this.pinned = pinned;
		}

		public Long getId() { return id; }
		public void setId(Long id) { this.id = id; }
		public long getAuthorId() { return authorId; }
		public String getBoardType() { return boardType; }
		public Long getJobRoleId() { return jobRoleId; }
		public Long getExperimentId() { return experimentId; }
		public String getTitle() { return title; }
		public String getBody() { return body; }
		public boolean isAnonymous() { return anonymous; }
		public Boolean getPinned() { return pinned; }
	}

	/** 커뮤니티 사이드바 "내 활동" 수 (12/21 QA). 글이 지워지면 함께 빠진다. 댓글 단 글은 글 수(한 글에 댓글 여러 개여도 1). */
	public record ActivityCounts(long written, long liked, long commented, long scrapped) {
	}

	/** comment INSERT 값. parentId 는 답글이면 원댓글 id, replyToUserId 는 답글에 단 답글이면 그 상대(아니면 null). */
	public static class CommentWrite {
		private Long id;
		private final long postId;
		private final long authorId;
		private final String body;
		private final Long parentId;
		private final Long replyToUserId;

		public CommentWrite(long postId, long authorId, String body, Long parentId, Long replyToUserId) {
			this.postId = postId;
			this.authorId = authorId;
			this.body = body;
			this.parentId = parentId;
			this.replyToUserId = replyToUserId;
		}

		public Long getId() { return id; }
		public void setId(Long id) { this.id = id; }
		public long getPostId() { return postId; }
		public long getAuthorId() { return authorId; }
		public String getBody() { return body; }
		public Long getParentId() { return parentId; }
		public Long getReplyToUserId() { return replyToUserId; }
	}

}
