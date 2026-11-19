package com.jecheol.member.service;

import com.jecheol.community.service.PostService;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.MemberProfile;
import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.dto.MemberSummary;
import com.jecheol.member.mapper.FollowMapper;
import com.jecheol.member.mapper.MemberMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** 팔로우·공개 프로필 규칙 (계약서 2장): 자기 자신 400, 없는·탈퇴 회원 404, 중복은 성공, 탈퇴 회원 프로필은 200 */
class FollowServiceTest {

    static final LoginUser ME = new LoginUser(2L, "MEMBER");

    MemberMapper memberMapper;
    FollowMapper followMapper;
    PostService postService;
    FollowService service;

    @BeforeEach
    void setUp() {
        memberMapper = mock(MemberMapper.class);
        followMapper = mock(FollowMapper.class);
        postService = mock(PostService.class);
        service = new FollowService(memberMapper, followMapper, postService);

        when(memberMapper.findById(3L)).thenReturn(member(3L, "두부장인", "ACTIVE"));
        when(memberMapper.findById(4L)).thenReturn(member(4L, "떠난회원", "WITHDRAWN"));
        when(postService.list(any(), any(), anyInt(), anyInt())).thenReturn(PageResponse.of(List.of(), 1, 5, 0));
    }

    static MemberRow member(Long id, String nickname, String status) {
        MemberRow m = new MemberRow();
        m.setUserId(id);
        m.setNickname(nickname);
        m.setStatus(status);
        m.setRole("MEMBER");
        return m;
    }

    static ErrorCode code(Throwable e) {
        return ((BusinessException) e).errorCode();
    }

    @Test
    void 자기_자신은_팔로우할_수_없다() {
        assertThatThrownBy(() -> service.follow(2L, ME))
                .extracting(FollowServiceTest::code).isEqualTo(ErrorCode.INVALID_INPUT);
        verify(followMapper, never()).insert(any(), any());
    }

    @Test
    void 없는_회원과_탈퇴_회원은_404() {
        assertThatThrownBy(() -> service.follow(99L, ME))
                .extracting(FollowServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
        assertThatThrownBy(() -> service.follow(4L, ME))
                .extracting(FollowServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
        verify(followMapper, never()).insert(any(), any());
    }

    @Test
    void 이미_팔로우_중이어도_성공한다() {
        when(followMapper.insert(2L, 3L)).thenReturn(0); // INSERT IGNORE로 아무 행도 안 들어감

        service.follow(3L, ME);

        verify(followMapper).insert(2L, 3L);
    }

    @Test
    void 팔로우하지_않은_회원_언팔로우도_성공한다() {
        when(followMapper.delete(2L, 3L)).thenReturn(0);

        service.unfollow(3L, ME);

        verify(followMapper).delete(2L, 3L);
    }

    @Test
    void 프로필은_팔로워_수와_내_팔로우_여부를_보여준다() {
        when(followMapper.countFollowers(3L)).thenReturn(5L);
        when(followMapper.countFollowing(3L)).thenReturn(2L);
        when(followMapper.exists(2L, 3L)).thenReturn(true);

        MemberProfile p = service.profile(3L, ME);

        assertThat(p.withdrawn()).isFalse();
        assertThat(p.nickname()).isEqualTo("두부장인");
        assertThat(p.followerCount()).isEqualTo(5L);
        assertThat(p.followingCount()).isEqualTo(2L);
        assertThat(p.followedByMe()).isTrue();
    }

    @Test
    void 로그인하지_않으면_팔로우_여부는_false() {
        assertThat(service.profile(3L, null).followedByMe()).isFalse();
        verify(followMapper, never()).exists(any(), any());
    }

    @Test
    void 탈퇴_회원_프로필은_닉네임을_숨기고_수는_0() {
        MemberProfile p = service.profile(4L, ME);

        assertThat(p.withdrawn()).isTrue();
        assertThat(p.nickname()).isEqualTo(MemberSummary.WITHDRAWN_NICKNAME);
        assertThat(p.followerCount()).isZero();
        assertThat(p.followingCount()).isZero();
        assertThat(p.followedByMe()).isFalse();
        verify(followMapper, never()).countFollowers(any());
    }

    @Test
    void 없는_회원_프로필과_목록은_404() {
        assertThatThrownBy(() -> service.profile(99L, ME))
                .extracting(FollowServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
        assertThatThrownBy(() -> service.followers(99L, 1, 20))
                .extracting(FollowServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
        assertThatThrownBy(() -> service.following(99L, 1, 20))
                .extracting(FollowServiceTest::code).isEqualTo(ErrorCode.NOT_FOUND);
    }
}
