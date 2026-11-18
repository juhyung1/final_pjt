package com.jecheol.member.dto;

import com.jecheol.community.dto.PostSummary;

import java.util.List;

/** GET /api/members/{id} 공개 프로필 (docs/api-contract.md 2장). 알레르기·아이디·이름은 넣지 않는다 */
public record MemberProfile(
        Long userId,
        String nickname,
        boolean withdrawn,
        long followerCount,
        long followingCount,
        boolean followedByMe,
        List<PostSummary> recentPosts
) {
}
