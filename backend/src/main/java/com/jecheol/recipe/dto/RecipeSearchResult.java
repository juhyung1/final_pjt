package com.jecheol.recipe.dto;

import java.util.List;

/**
 * GET /api/recipes 응답 (docs/api-contract.md 4장).
 * totalCount 는 알레르기 제외 후 전체 후보 수, items 는 그중 page·size 만큼.
 */
public record RecipeSearchResult(
        String allergyFilter,
        int excludedCount,
        int page,
        int size,
        int totalCount,
        List<Item> items
) {

    /** missingIngredients·missingCount 는 매핑 불완전(mappingComplete=false)이면 null. */
    public record Item(
            Long recipeId,
            String title,
            String imageUrl,
            boolean mappingComplete,
            List<String> missingIngredients,
            Integer missingCount
    ) {
    }
}
