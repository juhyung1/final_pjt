package com.jecheol.season.dto;

import java.time.LocalDate;
import java.util.List;

/** GET /api/ingredients/{id} 응답 (docs/api-contract.md 3장). */
public record IngredientDetailResponse(
        Long ingredientId,
        String name,
        String category,
        String description,
        String imageUrl,
        List<Integer> months,
        List<MonthSource> monthSources,
        List<SeasonResponse.Region> regions,
        List<RecipeItem> recipes,
        List<ChallengeItem> challenges
) {

    public record MonthSource(int month, String sourceUrl) {
    }

    public record RecipeItem(Long recipeId, String title, String imageUrl) {
    }

    public record ChallengeItem(Long challengeId, String title, LocalDate endDate) {
    }
}
