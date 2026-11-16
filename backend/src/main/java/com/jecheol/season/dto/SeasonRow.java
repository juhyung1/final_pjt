package com.jecheol.season.dto;

import java.math.BigDecimal;

/** SeasonMapper.findByMonth 한 행 (재료 × 산지, 산지 없으면 region 필드 null). */
public class SeasonRow {

    private Long ingredientId;
    private String name;
    private String category;
    private String imageUrl;
    private String monthSourceUrl;
    private Long regionId;
    private String sidoName;
    private String sigunguName;
    private BigDecimal latitude;
    private BigDecimal longitude;
    private String regionSourceUrl;

    public SeasonRow() {
    }

    public Long getIngredientId() { return ingredientId; }
    public void setIngredientId(Long ingredientId) { this.ingredientId = ingredientId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public String getMonthSourceUrl() { return monthSourceUrl; }
    public void setMonthSourceUrl(String monthSourceUrl) { this.monthSourceUrl = monthSourceUrl; }
    public Long getRegionId() { return regionId; }
    public void setRegionId(Long regionId) { this.regionId = regionId; }
    public String getSidoName() { return sidoName; }
    public void setSidoName(String sidoName) { this.sidoName = sidoName; }
    public String getSigunguName() { return sigunguName; }
    public void setSigunguName(String sigunguName) { this.sigunguName = sigunguName; }
    public BigDecimal getLatitude() { return latitude; }
    public void setLatitude(BigDecimal latitude) { this.latitude = latitude; }
    public BigDecimal getLongitude() { return longitude; }
    public void setLongitude(BigDecimal longitude) { this.longitude = longitude; }
    public String getRegionSourceUrl() { return regionSourceUrl; }
    public void setRegionSourceUrl(String regionSourceUrl) { this.regionSourceUrl = regionSourceUrl; }
}
