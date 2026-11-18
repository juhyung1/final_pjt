package com.jecheol.recipe.dto;

/**
 * 개인 레시피 INSERT·UPDATE·복사 파라미터. recipeId 는 INSERT 후 생성 키가 채워진다.
 * 복사일 때는 sourceRecipeId 만 쓰고 나머지 내용은 원본에서 가져온다.
 */
public class RecipeWrite {

    private Long recipeId;
    private Long ownerId;
    private Long sourceRecipeId;
    private String title;
    private String servingsText;
    private String imageUrl;
    private String tip;
    private boolean mappingComplete;

    public Long getRecipeId() { return recipeId; }
    public void setRecipeId(Long recipeId) { this.recipeId = recipeId; }
    public Long getOwnerId() { return ownerId; }
    public void setOwnerId(Long ownerId) { this.ownerId = ownerId; }
    public Long getSourceRecipeId() { return sourceRecipeId; }
    public void setSourceRecipeId(Long sourceRecipeId) { this.sourceRecipeId = sourceRecipeId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getServingsText() { return servingsText; }
    public void setServingsText(String servingsText) { this.servingsText = servingsText; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getTip() { return tip; }
    public void setTip(String tip) { this.tip = tip; }
    public boolean isMappingComplete() { return mappingComplete; }
    public void setMappingComplete(boolean mappingComplete) { this.mappingComplete = mappingComplete; }
}
