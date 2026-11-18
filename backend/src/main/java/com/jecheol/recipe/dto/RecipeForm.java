package com.jecheol.recipe.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * 개인 레시피 작성·수정 폼 (docs/api-contract.md 5장). 재료·단계는 통째로 교체한다.
 * ingredientId 가 없으면 서버가 표준명·별칭으로 매핑을 시도한다.
 */
public record RecipeForm(
        @NotBlank(message = "1~100자") @Size(max = 100, message = "1~100자") String title,
        @Size(max = 50, message = "50자 이하") String servingsText,
        @Size(max = 500, message = "500자 이하") String imageUrl,
        @Size(max = 2000, message = "2000자 이하") String tip,
        @NotEmpty(message = "1개 이상") @Size(max = 50, message = "50개 이하") List<@NotNull @Valid Line> ingredients,
        @NotEmpty(message = "1~20개") @Size(max = 20, message = "1~20개") List<@NotNull @Valid StepLine> steps
) {

    /** required 생략 = 필수 재료 */
    public record Line(
            @NotBlank(message = "1~100자") @Size(max = 100, message = "1~100자") String name,
            @Size(max = 50, message = "50자 이하") String amount,
            Long ingredientId,
            Boolean required,
            @Size(max = 30, message = "30자 이하") String section
    ) {
        public boolean isRequired() {
            return required == null || required;
        }
    }

    public record StepLine(
            @NotBlank(message = "1~1000자") @Size(max = 1000, message = "1~1000자") String description,
            @Size(max = 500, message = "500자 이하") String imageUrl
    ) {
    }
}
