package com.jecheol.recipe.dto;

/** 재료 매핑용 사전 한 행: 표준명 또는 별칭 → ingredientId. */
public class IngredientNameRow {

    private String name;
    private Long ingredientId;

    public IngredientNameRow() {
    }

    public IngredientNameRow(String name, Long ingredientId) {
        this.name = name;
        this.ingredientId = ingredientId;
    }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Long getIngredientId() { return ingredientId; }
    public void setIngredientId(Long ingredientId) { this.ingredientId = ingredientId; }
}
