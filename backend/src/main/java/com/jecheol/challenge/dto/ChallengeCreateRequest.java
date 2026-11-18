package com.jecheol.challenge.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** POST /api/challenges (운영자) */
public record ChallengeCreateRequest(
        @NotBlank(message = "1~100자") @Size(max = 100, message = "1~100자") String title,
        @Size(max = 2000, message = "2000자 이하") String description,
        Long ingredientId,
        @NotNull(message = "필수 값입니다.") LocalDate startDate,
        @NotNull(message = "필수 값입니다.") LocalDate endDate,
        @NotNull(message = "1~100") @Min(value = 1, message = "1~100") @Max(value = 100, message = "1~100") Integer targetCount,
        @Size(max = 500, message = "500자 이하") String imageUrl
) {

    /** 필드 이름이 그대로 fieldErrors.field 로 나간다 */
    @AssertTrue(message = "종료일은 시작일과 같거나 이후여야 합니다.")
    public boolean isEndDate() {
        return startDate == null || endDate == null || !endDate.isBefore(startDate);
    }
}
