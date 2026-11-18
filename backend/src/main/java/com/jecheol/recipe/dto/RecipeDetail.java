package com.jecheol.recipe.dto;

import java.util.List;

/** GET /api/recipes/{id} 응답 (docs/api-contract.md 4장). 개인 레시피는 sourceRecipeId 도 채운다. */
public record RecipeDetail(
        Long recipeId,
        String type,
        String title,
        String cookMethod,
        String dishType,
        String servingsText,
        String imageUrl,
        String sourceUrl,
        String tip,
        Long sourceRecipeId,
        List<Ingredient> ingredients,
        List<Step> steps,
        AllergyResult allergy
) {

    public record Ingredient(int lineNo, String name, String amount, Long ingredientId, boolean required,
                             String section) {
    }

    public record Step(int stepNo, String description, String imageUrl) {
    }
}
