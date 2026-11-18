package com.jecheol.community.service;

import com.jecheol.community.dto.CommentResponse;
import com.jecheol.community.dto.CommentRow;
import com.jecheol.community.dto.CommentWrite;
import com.jecheol.community.mapper.CommentMapper;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** 댓글 (docs/api-contract.md 8장). 수정은 작성자만, 삭제는 작성자 또는 운영자 */
@Service
@Transactional
public class CommentService {

    private final CommentMapper commentMapper;
    private final PostService postService;

    public CommentService(CommentMapper commentMapper, PostService postService) {
        this.commentMapper = commentMapper;
        this.postService = postService;
    }

    @Transactional(readOnly = true)
    public PageResponse<CommentResponse> list(Long postId, int page, int size, LoginUser me) {
        postService.requireExists(postId);
        Long viewerId = me == null ? null : me.userId();
        long total = commentMapper.countByPost(postId);
        List<CommentResponse> items = commentMapper.findPageByPost(postId, (page - 1) * size, size).stream()
                .map(r -> r.toResponse(viewerId)).toList();
        return PageResponse.of(items, page, size, total);
    }

    public CommentResponse create(Long postId, String content, LoginUser me) {
        postService.requireExists(postId);
        CommentWrite w = new CommentWrite();
        w.setPostId(postId);
        w.setUserId(me.userId());
        w.setContent(content.strip());
        commentMapper.insert(w);
        return commentMapper.findById(w.getCommentId()).toResponse(me.userId());
    }

    public CommentResponse update(Long commentId, String content, LoginUser me) {
        CommentRow row = find(commentId);
        if (!row.getUserId().equals(me.userId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "작성자만 수정할 수 있습니다.");
        }
        commentMapper.update(commentId, content.strip());
        return find(commentId).toResponse(me.userId());
    }

    public void delete(Long commentId, LoginUser me) {
        CommentRow row = find(commentId);
        if (!row.getUserId().equals(me.userId()) && !me.isAdmin()) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "작성자만 삭제할 수 있습니다.");
        }
        commentMapper.delete(commentId);
    }

    private CommentRow find(Long commentId) {
        CommentRow row = commentMapper.findById(commentId);
        if (row == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "댓글을 찾을 수 없습니다.");
        }
        return row;
    }
}
