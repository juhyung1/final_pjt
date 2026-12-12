package com.ssafy.jobslab.domain.community.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentRow;
import com.ssafy.jobslab.domain.community.dto.PostDtos.CommentWrite;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostLock;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostRow;
import com.ssafy.jobslab.domain.community.dto.PostDtos.PostWrite;

/** 게시판·댓글 (W3-02). 쿼리는 resources/mapper/community/PostMapper.xml 에 있다. */
@Mapper
public interface PostMapper {

	/** null 인 조건은 빼고 찾는다. keyword 는 LIKE 와일드카드(%, _)·이스케이프 문자(!) 앞에 ! 를 붙인 값. */
	List<PostRow> findPosts(@Param("boardType") String boardType, @Param("jobRoleId") Long jobRoleId,
			@Param("noJobRole") boolean noJobRole, @Param("keyword") String keyword, @Param("offset") int offset, @Param("limit") int limit);

	long countPosts(@Param("boardType") String boardType, @Param("jobRoleId") Long jobRoleId,
			@Param("noJobRole") boolean noJobRole, @Param("keyword") String keyword);

	Optional<PostRow> findPost(long id);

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

	Optional<CommentRow> findComment(long id);

	Optional<Long> lockCommentAuthor(long id);

	void insertComment(CommentWrite comment);

	void updateComment(@Param("id") long id, @Param("body") String body);

	void deleteComment(long id);

	void deleteCommentsByPost(long postId);

}
