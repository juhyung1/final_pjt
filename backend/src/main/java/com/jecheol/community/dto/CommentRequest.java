package com.jecheol.community.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 댓글 작성·수정 */
public record CommentRequest(
        @NotBlank(message = "1~1000자") @Size(max = 1000, message = "1~1000자") String content
) {
}
