package com.jecheol.recipe.dto;

import java.util.List;

/**
 * POST /api/me/recipes 본문. sourceRecipeId 가 있으면 복사(나머지 무시), 없으면 RecipeForm 으로 새로 작성.
 * 검증은 새 작성일 때만 RecipeForm 기준으로 한다.
 */
public record MyRecipeCreateRequest(
        Long sourceRecipeId,
        String title,
        String servingsText,
        String imageUrl,
        String tip,
        List<RecipeForm.Line> ingredients,
        List<RecipeForm.StepLine> steps
) {

    public boolean isCopy() {
        return sourceRecipeId != null;
    }

    public RecipeForm toForm() {
        return new RecipeForm(title, servingsText, imageUrl, tip, ingredients, steps);
    }
}
