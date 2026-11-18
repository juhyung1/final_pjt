package com.jecheol.recipe.dto;

import java.time.LocalDateTime;

/** GET /api/me/recipes 항목. imageUrl 은 목록 카드용으로 추가. */
public class MyRecipeSummary {

    private Long recipeId;
    private String title;
    private String imageUrl;
    private Long sourceRecipeId;
    private LocalDateTime updatedAt;

    public Long getRecipeId() { return recipeId; }
    public void setRecipeId(Long recipeId) { this.recipeId = recipeId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public Long getSourceRecipeId() { return sourceRecipeId; }
    public void setSourceRecipeId(Long sourceRecipeId) { this.sourceRecipeId = sourceRecipeId; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
