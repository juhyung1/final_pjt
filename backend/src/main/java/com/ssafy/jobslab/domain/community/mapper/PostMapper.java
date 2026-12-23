package com.ssafy.jobslab.domain.community.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentLock;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentRow;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentWrite;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostLock;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostRow;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostWrite;

/** 게시판·댓글 (W3-02). 쿼리는 resources/mapper/community/PostMapper.xml 에 있다. */
@Mapper
public interface PostMapper {

	/** null 인 조건은 빼고 찾는다. keyword 는 LIKE 와일드카드(%, _)·이스케이프 문자(!) 앞에 ! 를 붙인 값이고 searchIn 은 찾을 곳(PostService.SEARCH_INS, null 이면 제목+본문)이다. sort 는 PostService.SORT_*. */
	List<PostRow> findPosts(@Param("boardType") String boardType, @Param("jobRoleId") Long jobRoleId,
			@Param("noJobRole") boolean noJobRole, @Param("keyword") String keyword, @Param("searchIn") String searchIn, @Param("sort") String sort,
			@Param("offset") int offset, @Param("limit") int limit, @Param("viewerId") Long viewerId);

	long countPosts(@Param("boardType") String boardType, @Param("jobRoleId") Long jobRoleId,
			@Param("noJobRole") boolean noJobRole, @Param("keyword") String keyword, @Param("searchIn") String searchIn);

	/** viewerId 는 비로그인이면 null (likedByMe·scrappedByMe 가 false). */
	Optional<PostRow> findPost(@Param("id") long id, @Param("viewerId") Long viewerId);

	/** 글 행을 잠그고 작성자 id·공개 여부를 읽는다. 없으면 빈 값. */
	Optional<PostLock> lockPost(long id);

	void insertPost(PostWrite post);

	void updatePost(PostWrite post);

	void deletePost(long id);

	int countJobRole(long id);

	/** 내 실험의 상태(잠금 읽기). 없거나 남의 실험이면 빈 값. */
	Optional<String> findOwnedExperimentStatus(@Param("id") long id, @Param("ownerId") long ownerId);

	List<CommentRow> findComments(@Param("postId") long postId, @Param("offset") int offset,
			@Param("limit") int limit);

	long countComments(long postId);

	/** 삭제된 원댓글 자리를 뺀 댓글 수(글 목록의 댓글 수와 같은 기준). */
	long countVisibleComments(long postId);

	Optional<CommentRow> findComment(long id);

	/** 댓글의 글·원댓글·작성자·삭제 여부(잠그지 않는 읽기). 글 행을 잠그기 전에 어느 글인지 알려고 쓴다. */
	Optional<CommentLock> findCommentRef(long id);

	/** 댓글 행 잠금 읽기. 잠금 순서는 users → post → comment. */
	Optional<CommentLock> lockComment(long id);

	void insertComment(CommentWrite comment);

	void updateComment(@Param("id") long id, @Param("body") String body);

	void deleteComment(long id);

	/** 답글이 남아 있는 원댓글을 지울 때: 행은 남기고 삭제 시각만 채운다. */
	void softDeleteComment(long id);

	long countReplies(long rootId);

	/** 답글을 먼저 지운다(parent_id FK). 그다음 deleteCommentsByPost 가 원댓글을 지운다. */
	void deleteRepliesByPost(long postId);

	void deleteCommentsByPost(long postId);

	int countCommentReport(@Param("commentId") long commentId, @Param("reporterId") long reporterId);

	/** targetAuthorId: 신고당한 글쓴이. 댓글이 지워져도 누구의 댓글이었는지 남긴다. */
	void insertCommentReport(@Param("commentId") long commentId, @Param("reporterId") long reporterId,
			@Param("targetAuthorId") long targetAuthorId,
			@Param("reason") String reason, @Param("memo") String memo);

	/** 조회수 +1. updated_at 은 그대로 둔다(수정 시각이 아니다). */
	void incrementViewCount(long postId);

	int deleteLike(@Param("postId") long postId, @Param("userId") long userId);

	void insertLike(@Param("postId") long postId, @Param("userId") long userId);

	long countLikes(long postId);

	int deleteScrap(@Param("postId") long postId, @Param("userId") long userId);

	void insertScrap(@Param("postId") long postId, @Param("userId") long userId);

	long countScraps(long postId);

	int countReport(@Param("postId") long postId, @Param("reporterId") long reporterId);

	/** targetAuthorId: 신고당한 글쓴이. 글이 지워져도 누구의 글이었는지 남긴다. */
	void insertReport(@Param("postId") long postId, @Param("reporterId") long reporterId,
			@Param("targetAuthorId") long targetAuthorId,
			@Param("reason") String reason, @Param("memo") String memo);

	/** 글을 지우기 전에 참여 기록을 먼저 지운다(FK). */
	void deleteLikesByPost(long postId);

	void deleteScrapsByPost(long postId);

	/** 인기글 (12/21 QA): since 이후에 쓴 공개 글 중 좋아요를 1개 이상 받은 글을 좋아요 많은 순(같으면 조회수·최신순)으로 limit 개. */
	List<PostRow> findPopularPosts(@Param("since") LocalDateTime since, @Param("limit") int limit,
			@Param("viewerId") Long viewerId);

	/** 내 활동 (12/21 QA). type 은 WRITTEN·LIKED·COMMENTED·SCRAPPED. viewerId 는 나(likedByMe·scrappedByMe 도 나 기준). 최신 글순. */
	List<PostRow> findActivityPosts(@Param("viewerId") long viewerId, @Param("type") String type,
			@Param("offset") int offset, @Param("limit") int limit);

	long countActivityPosts(@Param("viewerId") long viewerId, @Param("type") String type);

}
