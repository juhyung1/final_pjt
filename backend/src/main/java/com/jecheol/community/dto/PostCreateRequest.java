package com.jecheol.community.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** POST /api/posts. challengeId가 있으면 category는 REVIEW로 강제 */
public record PostCreateRequest(
        @NotNull(message = "FREE 또는 REVIEW") PostCategory category,
        @NotBlank(message = "1~100자") @Size(max = 100, message = "1~100자") String title,
        @NotBlank(message = "1~10000자") @Size(max = 10000, message = "1~10000자") String content,
        Long challengeId
) {
}
