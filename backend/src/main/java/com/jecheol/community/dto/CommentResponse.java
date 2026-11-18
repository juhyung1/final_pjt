package com.jecheol.community.dto;

import com.jecheol.member.dto.MemberSummary;

import java.time.LocalDateTime;

/** Comment (docs/api-contract.md 8장) */
public record CommentResponse(
        Long commentId,
        Long postId,
        MemberSummary author,
        String content,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        boolean mine
) {
}
