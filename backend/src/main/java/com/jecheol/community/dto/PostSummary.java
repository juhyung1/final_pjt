package com.jecheol.community.dto;

import com.jecheol.member.dto.MemberSummary;

import java.time.LocalDateTime;

/** 게시글 목록 항목 (docs/api-contract.md 8장). 챌린지 인증 후기 목록에서도 쓴다. */
public record PostSummary(
        Long postId,
        String category,
        String title,
        MemberSummary author,
        ChallengeRef challenge,
        int commentCount,
        LocalDateTime createdAt
) {

    public record ChallengeRef(Long challengeId, String title) {
    }
}
