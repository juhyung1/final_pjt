package com.jecheol.community.mapper;

import com.jecheol.community.dto.PostCategory;
import com.jecheol.community.dto.PostDetailRow;
import com.jecheol.community.dto.PostSummaryRow;
import com.jecheol.community.dto.PostWrite;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface PostMapper {

    long count(@Param("category") PostCategory category, @Param("authorId") Long authorId);

    /** 최신순 */
    List<PostSummaryRow> findPage(@Param("category") PostCategory category, @Param("authorId") Long authorId,
                                  @Param("offset") int offset, @Param("size") int size);

    PostDetailRow findById(@Param("postId") Long postId);

    /** 작성자 확인용. 없으면 null */
    Long findAuthorId(@Param("postId") Long postId);

    int insert(@Param("w") PostWrite w);

    int update(@Param("postId") Long postId, @Param("title") String title, @Param("content") String content);

    /** 댓글은 FK CASCADE로 함께 삭제 */
    int delete(@Param("postId") Long postId);
}
