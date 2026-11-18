package com.jecheol.community.dto;

import com.jecheol.member.dto.MemberSummary;

import java.time.LocalDateTime;

/** PostDetail = PostSummary + { content, updatedAt, mine } (docs/api-contract.md 8장) */
public record PostDetail(
        Long postId,
        String category,
        String title,
        MemberSummary author,
        PostSummary.ChallengeRef challenge,
        int commentCount,
        LocalDateTime createdAt,
        String content,
        LocalDateTime updatedAt,
        boolean mine
) {
}
