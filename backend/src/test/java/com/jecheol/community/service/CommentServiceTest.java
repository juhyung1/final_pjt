package com.jecheol.community.service;

import com.jecheol.community.dto.CommentRow;
import com.jecheol.community.mapper.CommentMapper;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.security.LoginUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 댓글 규칙 (계약서 8장): 없는 글 404, 수정은 작성자만, 삭제는 작성자+운영자 */
class CommentServiceTest {

    static final LoginUser AUTHOR = new LoginUser(2L, "MEMBER");
    static final LoginUser OTHER = new LoginUser(3L, "MEMBER");
    static final LoginUser ADMIN = new LoginUser(1L, "ADMIN");

    CommentMapper commentMapper;
    PostService postService;
    CommentService service;

    @BeforeEach
    void setUp() {
        commentMapper = mock(CommentMapper.class);
        postService = mock(PostService.class);
        service = new CommentService(commentMapper, postService);

        CommentRow row = new CommentRow();
        row.setCommentId(7L);
        row.setPostId(5L);
        row.setUserId(2L);
        row.setNickname("연근러버");
        row.setUserStatus("ACTIVE");
        row.setContent("댓글");
        row.setCreatedAt(LocalDateTime.now());
        when(commentMapper.findById(7L)).thenReturn(row);
    }

    static ErrorCode code(Throwable e) {
        return ((BusinessException) e).errorCode();
    }

    @Test
    void 없는_글에는_댓글을_달_수_없다() {
        doThrow(new BusinessException(ErrorCode.NOT_FOUND)).when(postService).requireExists(99L);

        assertThatThrownBy(() -> service.create(99L, "댓글", AUTHOR))
                .extracting(CommentServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
        verify(commentMapper, never()).insert(any());
    }

    @Test
    void 수정은_작성자만_운영자도_403() {
        assertThatThrownBy(() -> service.update(7L, "고침", ADMIN))
                .extracting(CommentServiceTest::code).isEqualTo(ErrorCode.FORBIDDEN);
        verify(commentMapper, never()).update(any(), any());

        service.update(7L, "  고침 ", AUTHOR);
        verify(commentMapper).update(7L, "고침");
    }

    @Test
    void 남의_댓글_삭제는_403_운영자는_가능() {
        assertThatThrownBy(() -> service.delete(7L, OTHER))
                .extracting(CommentServiceTest::code).isEqualTo(ErrorCode.FORBIDDEN);
        verify(commentMapper, never()).delete(any());

        service.delete(7L, ADMIN);
        verify(commentMapper).delete(7L);
    }

    @Test
    void 없는_댓글은_404() {
        assertThatThrownBy(() -> service.delete(99L, ADMIN))
                .extracting(CommentServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
        assertThatThrownBy(() -> service.update(99L, "x", AUTHOR))
                .extracting(CommentServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
    }
}
