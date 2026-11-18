package com.jecheol.community.mapper;

import com.jecheol.community.dto.CommentRow;
import com.jecheol.community.dto.CommentWrite;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.List;

@Mapper
public interface CommentMapper {

    long countByPost(@Param("postId") Long postId);

    /** 오래된순 */
    List<CommentRow> findPageByPost(@Param("postId") Long postId, @Param("offset") int offset, @Param("size") int size);

    CommentRow findById(@Param("commentId") Long commentId);

    int insert(@Param("w") CommentWrite w);

    int update(@Param("commentId") Long commentId, @Param("content") String content);

    int delete(@Param("commentId") Long commentId);
}
