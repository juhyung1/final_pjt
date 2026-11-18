package com.jecheol.recipe.dto;

/** recipes 한 행 (목록 후보·상세 머리 공용). */
public class RecipeRow {

    private Long recipeId;
    private String type;
    private Long ownerId;
    private Long sourceRecipeId;
    private String title;
    private String cookMethod;
    private String dishType;
    private String servingsText;
    private String imageUrl;
    private String sourceUrl;
    private String tip;
    private boolean mappingComplete;

    public Long getRecipeId() { return recipeId; }
    public void setRecipeId(Long recipeId) { this.recipeId = recipeId; }
    public String getType() { return type; }
    public void setType(String type) { this.type = type; }
    public Long getOwnerId() { return ownerId; }
    public void setOwnerId(Long ownerId) { this.ownerId = ownerId; }
    public Long getSourceRecipeId() { return sourceRecipeId; }
    public void setSourceRecipeId(Long sourceRecipeId) { this.sourceRecipeId = sourceRecipeId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getCookMethod() { return cookMethod; }
    public void setCookMethod(String cookMethod) { this.cookMethod = cookMethod; }
    public String getDishType() { return dishType; }
    public void setDishType(String dishType) { this.dishType = dishType; }
    public String getServingsText() { return servingsText; }
    public void setServingsText(String servingsText) { this.servingsText = servingsText; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getSourceUrl() { return sourceUrl; }
    public void setSourceUrl(String sourceUrl) { this.sourceUrl = sourceUrl; }
    public String getTip() { return tip; }
    public void setTip(String tip) { this.tip = tip; }
    public boolean isMappingComplete() { return mappingComplete; }
    public void setMappingComplete(boolean mappingComplete) { this.mappingComplete = mappingComplete; }
}
