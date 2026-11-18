package com.jecheol.recipe.dto;

/** recipe_steps 한 행. */
public class RecipeStepRow {

    private int stepNo;
    private String description;
    private String imageUrl;

    public int getStepNo() { return stepNo; }
    public void setStepNo(int stepNo) { this.stepNo = stepNo; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
}
