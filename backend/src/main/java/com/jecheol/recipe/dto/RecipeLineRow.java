package com.jecheol.recipe.dto;

import java.util.Arrays;
import java.util.List;

/**
 * recipe_ingredients 한 행 + 매핑된 재료의 표준명·검토 상태·알레르기 ID.
 * allergenIdsCsv 는 SQL GROUP_CONCAT 결과("1,3"), 미매핑·연결 없음이면 null.
 */
public class RecipeLineRow {

    private Long recipeId;
    private int lineNo;
    private String nameRaw;
    private String amountText;
    private Long ingredientId;
    private String ingredientName;
    private boolean required;
    private String section;
    private String allergenReview;
    private String allergenIdsCsv;

    public RecipeLineRow() {
    }

    /** 테스트용 */
    public RecipeLineRow(Long recipeId, int lineNo, String nameRaw, Long ingredientId, String ingredientName,
                         boolean required, String allergenReview, String allergenIdsCsv) {
        this.recipeId = recipeId;
        this.lineNo = lineNo;
        this.nameRaw = nameRaw;
        this.ingredientId = ingredientId;
        this.ingredientName = ingredientName;
        this.required = required;
        this.allergenReview = allergenReview;
        this.allergenIdsCsv = allergenIdsCsv;
    }

    public List<Long> allergenIds() {
        if (allergenIdsCsv == null || allergenIdsCsv.isBlank()) {
            return List.of();
        }
        return Arrays.stream(allergenIdsCsv.split(",")).map(String::trim).map(Long::valueOf).toList();
    }

    public boolean isMapped() {
        return ingredientId != null;
    }

    public boolean isUnreviewed() {
        return "UNREVIEWED".equals(allergenReview);
    }

    /** 화면 표시·부족 재료 이름: 표준명이 있으면 표준명, 없으면 원문 */
    public String displayName() {
        return ingredientName != null ? ingredientName : nameRaw;
    }

    public Long getRecipeId() { return recipeId; }
    public void setRecipeId(Long recipeId) { this.recipeId = recipeId; }
    public int getLineNo() { return lineNo; }
    public void setLineNo(int lineNo) { this.lineNo = lineNo; }
    public String getNameRaw() { return nameRaw; }
    public void setNameRaw(String nameRaw) { this.nameRaw = nameRaw; }
    public String getAmountText() { return amountText; }
    public void setAmountText(String amountText) { this.amountText = amountText; }
    public Long getIngredientId() { return ingredientId; }
    public void setIngredientId(Long ingredientId) { this.ingredientId = ingredientId; }
    public String getIngredientName() { return ingredientName; }
    public void setIngredientName(String ingredientName) { this.ingredientName = ingredientName; }
    public boolean isRequired() { return required; }
    public void setRequired(boolean required) { this.required = required; }
    public String getSection() { return section; }
    public void setSection(String section) { this.section = section; }
    public String getAllergenReview() { return allergenReview; }
    public void setAllergenReview(String allergenReview) { this.allergenReview = allergenReview; }
    public String getAllergenIdsCsv() { return allergenIdsCsv; }
    public void setAllergenIdsCsv(String allergenIdsCsv) { this.allergenIdsCsv = allergenIdsCsv; }
}
