package com.jecheol.recipe.dto;

/** recipe_ingredients INSERT 한 줄. */
public record LineWrite(int lineNo, String nameRaw, String amountText, Long ingredientId, boolean required,
                        String section) {
}
