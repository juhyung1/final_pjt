package com.jecheol.member.service;

import com.jecheol.community.dto.PostSummary;
import com.jecheol.community.service.PostService;
import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.MemberProfile;
import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.dto.MemberSummary;
import com.jecheol.member.dto.MemberSummaryRow;
import com.jecheol.member.mapper.FollowMapper;
import com.jecheol.member.mapper.MemberMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * 공개 프로필·팔로우 (docs/api-contract.md 2장).
 * - 탈퇴 회원 프로필은 200(withdrawn=true, 수 0, 팔로우 불가), 팔로우하면 404
 * - 수·목록은 탈퇴하지 않은 회원만
 */
@Service
@Transactional
public class FollowService {

    static final int RECENT_POSTS = 5;

    private final MemberMapper memberMapper;
    private final FollowMapper followMapper;
    private final PostService postService;

    public FollowService(MemberMapper memberMapper, FollowMapper followMapper, PostService postService) {
        this.memberMapper = memberMapper;
        this.followMapper = followMapper;
        this.postService = postService;
    }

    @Transactional(readOnly = true)
    public MemberProfile profile(Long userId, LoginUser me) {
        MemberRow m = find(userId);
        MemberSummary s = MemberSummary.of(m.getUserId(), m.getNickname(), m.getStatus());
        List<PostSummary> recent = postService.list(null, userId, 1, RECENT_POSTS).items();
        if (s.withdrawn()) {
            return new MemberProfile(s.userId(), s.nickname(), true, 0, 0, false, recent);
        }
        boolean followed = me != null && followMapper.exists(me.userId(), userId);
        return new MemberProfile(s.userId(), s.nickname(), false,
                followMapper.countFollowers(userId), followMapper.countFollowing(userId), followed, recent);
    }

    /** 이미 팔로우 중이어도 성공 */
    public void follow(Long userId, LoginUser me) {
        if (userId.equals(me.userId())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "자기 자신은 팔로우할 수 없습니다.");
        }
        MemberRow m = find(userId);
        if ("WITHDRAWN".equals(m.getStatus())) {
            throw notFound();
        }
        followMapper.insert(me.userId(), userId);
    }

    /** 팔로우하지 않았어도 성공 */
    public void unfollow(Long userId, LoginUser me) {
        followMapper.delete(me.userId(), userId);
    }

    @Transactional(readOnly = true)
    public PageResponse<MemberSummary> followers(Long userId, int page, int size) {
        find(userId);
        List<MemberSummary> items = followMapper.findFollowers(userId, (page - 1) * size, size).stream()
                .map(MemberSummaryRow::toSummary).toList();
        return PageResponse.of(items, page, size, followMapper.countFollowers(userId));
    }

    @Transactional(readOnly = true)
    public PageResponse<MemberSummary> following(Long userId, int page, int size) {
        find(userId);
        List<MemberSummary> items = followMapper.findFollowing(userId, (page - 1) * size, size).stream()
                .map(MemberSummaryRow::toSummary).toList();
        return PageResponse.of(items, page, size, followMapper.countFollowing(userId));
    }

    private MemberRow find(Long userId) {
        MemberRow m = memberMapper.findById(userId);
        if (m == null) {
            throw notFound();
        }
        return m;
    }

    private static BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "회원을 찾을 수 없습니다.");
    }
}
