package com.jecheol.season.dto;

/** GET /api/ingredients?q= 자동완성 항목. */
public record IngredientOption(Long ingredientId, String name) {
}
