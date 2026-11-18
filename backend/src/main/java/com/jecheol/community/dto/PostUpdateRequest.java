package com.jecheol.community.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** PATCH /api/posts/{id}. 보낸 필드만 바꾼다(null = 그대로). 빈 문자열은 400 */
public record PostUpdateRequest(
        @Size(min = 1, max = 100, message = "1~100자") @Pattern(regexp = "(?s).*\\S.*", message = "1~100자") String title,
        @Size(min = 1, max = 10000, message = "1~10000자") @Pattern(regexp = "(?s).*\\S.*", message = "1~10000자") String content
) {

    @AssertTrue(message = "title 또는 content 중 하나는 보내야 합니다.")
    public boolean isAnyField() {
        return title != null || content != null;
    }
}
