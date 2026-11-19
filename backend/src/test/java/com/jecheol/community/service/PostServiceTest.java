package com.jecheol.community.service;

import com.jecheol.challenge.dto.ChallengeRow;
import com.jecheol.challenge.mapper.ChallengeMapper;
import com.jecheol.community.dto.PostCategory;
import com.jecheol.community.dto.PostCreateRequest;
import com.jecheol.community.dto.PostDetailRow;
import com.jecheol.community.dto.PostUpdateRequest;
import com.jecheol.community.dto.PostWrite;
import com.jecheol.community.mapper.PostMapper;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.security.LoginUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 게시글 규칙 (계약서 8장): 인증 후기 검사 순서 400 → 409 → 409, 수정은 작성자만, 삭제는 작성자+운영자 */
class PostServiceTest {

    static final LocalDate TODAY = LocalDate.now(ZoneId.of("Asia/Seoul"));
    static final LoginUser MEMBER = new LoginUser(2L, "MEMBER");
    static final LoginUser OTHER = new LoginUser(3L, "MEMBER");
    static final LoginUser ADMIN = new LoginUser(1L, "ADMIN");

    PostMapper postMapper;
    ChallengeMapper challengeMapper;
    PostService service;

    @BeforeEach
    void setUp() {
        postMapper = mock(PostMapper.class);
        challengeMapper = mock(ChallengeMapper.class);
        service = new PostService(postMapper, challengeMapper);
        when(postMapper.findById(any())).thenReturn(mock(PostDetailRow.class));
    }

    static ChallengeRow challenge(LocalDate start, LocalDate end) {
        ChallengeRow c = new ChallengeRow();
        c.setChallengeId(10L);
        c.setStartDate(start);
        c.setEndDate(end);
        return c;
    }

    PostWrite inserted() {
        ArgumentCaptor<PostWrite> captor = ArgumentCaptor.forClass(PostWrite.class);
        verify(postMapper).insert(captor.capture());
        return captor.getValue();
    }

    BusinessException createFails(Long challengeId) {
        PostCreateRequest req = new PostCreateRequest(PostCategory.FREE, "제목", "본문", challengeId);
        return (BusinessException) org.assertj.core.api.Assertions.catchThrowable(() -> service.create(req, MEMBER));
    }

    // ---- 글쓰기 ----

    @Test
    void 챌린지_없는_글은_요청한_분류로_저장하고_앞뒤_공백을_뗀다() {
        service.create(new PostCreateRequest(PostCategory.FREE, "  제목 ", " 본문  ", null), MEMBER);

        PostWrite w = inserted();
        assertThat(w.getCategory()).isEqualTo("FREE");
        assertThat(w.getUserId()).isEqualTo(2L);
        assertThat(w.getChallengeId()).isNull();
        assertThat(w.getTitle()).isEqualTo("제목");
        assertThat(w.getContent()).isEqualTo("본문");
    }

    @Test
    void 진행_중이고_참여한_챌린지면_분류를_REVIEW로_강제한다() {
        when(challengeMapper.findById(10L, null)).thenReturn(challenge(TODAY.minusDays(1), TODAY.plusDays(1)));
        when(challengeMapper.findJoinedAt(10L, 2L)).thenReturn(LocalDateTime.now());

        service.create(new PostCreateRequest(PostCategory.FREE, "제목", "본문", 10L), MEMBER);

        PostWrite w = inserted();
        assertThat(w.getCategory()).isEqualTo("REVIEW");
        assertThat(w.getChallengeId()).isEqualTo(10L);
    }

    @Test
    void 시작일과_종료일_당일도_진행_중으로_본다() {
        when(challengeMapper.findById(10L, null)).thenReturn(challenge(TODAY, TODAY));
        when(challengeMapper.findJoinedAt(10L, 2L)).thenReturn(LocalDateTime.now());

        service.create(new PostCreateRequest(PostCategory.REVIEW, "제목", "본문", 10L), MEMBER);

        assertThat(inserted().getChallengeId()).isEqualTo(10L);
    }

    @Test
    void 없는_챌린지면_400() {
        assertThat(createFails(10L).errorCode()).isEqualTo(ErrorCode.INVALID_INPUT);
        verify(postMapper, never()).insert(any());
    }

    @Test
    void 예정된_챌린지면_409_진행_중_아님() {
        when(challengeMapper.findById(10L, null)).thenReturn(challenge(TODAY.plusDays(1), TODAY.plusDays(10)));

        assertThat(createFails(10L).errorCode()).isEqualTo(ErrorCode.CHALLENGE_NOT_ACTIVE);
        verify(postMapper, never()).insert(any());
    }

    @Test
    void 종료된_챌린지는_참여_여부보다_먼저_진행_중_아님으로_막는다() {
        when(challengeMapper.findById(10L, null)).thenReturn(challenge(TODAY.minusDays(10), TODAY.minusDays(1)));

        assertThat(createFails(10L).errorCode()).isEqualTo(ErrorCode.CHALLENGE_NOT_ACTIVE);
        verify(challengeMapper, never()).findJoinedAt(anyLong(), anyLong());
    }

    @Test
    void 진행_중이어도_참여하지_않았으면_409_미참여() {
        when(challengeMapper.findById(10L, null)).thenReturn(challenge(TODAY.minusDays(1), TODAY.plusDays(1)));

        assertThat(createFails(10L).errorCode()).isEqualTo(ErrorCode.NOT_PARTICIPANT);
        verify(postMapper, never()).insert(any());
    }

    // ---- 수정·삭제 ----

    @Test
    void 수정은_작성자만_운영자도_403() {
        when(postMapper.findAuthorId(5L)).thenReturn(2L);
        PostUpdateRequest req = new PostUpdateRequest("새 제목", null);

        assertThatThrownBy(() -> service.update(5L, req, ADMIN))
                .isInstanceOf(BusinessException.class)
                .extracting(e -> ((BusinessException) e).errorCode()).isEqualTo(ErrorCode.FORBIDDEN);
        verify(postMapper, never()).update(any(), any(), any());

        service.update(5L, new PostUpdateRequest(" 새 제목 ", null), MEMBER);
        verify(postMapper).update(5L, "새 제목", null);
    }

    @Test
    void 삭제는_작성자와_운영자만() {
        when(postMapper.findAuthorId(5L)).thenReturn(2L);

        assertThatThrownBy(() -> service.delete(5L, OTHER))
                .extracting(e -> ((BusinessException) e).errorCode()).isEqualTo(ErrorCode.FORBIDDEN);
        verify(postMapper, never()).delete(any());

        service.delete(5L, ADMIN);
        service.delete(5L, MEMBER);
        verify(postMapper, org.mockito.Mockito.times(2)).delete(5L);
    }

    @Test
    void 없는_글을_수정_삭제하면_404() {
        when(postMapper.findAuthorId(99L)).thenReturn(null); // Mockito 기본값은 0L이라 명시
        assertThatThrownBy(() -> service.delete(99L, ADMIN))
                .extracting(e -> ((BusinessException) e).errorCode()).isEqualTo(ErrorCode.NOT_FOUND);
        assertThatThrownBy(() -> service.update(99L, new PostUpdateRequest("t", null), MEMBER))
                .extracting(e -> ((BusinessException) e).errorCode()).isEqualTo(ErrorCode.NOT_FOUND);
    }
}
