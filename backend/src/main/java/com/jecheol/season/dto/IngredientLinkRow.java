package com.jecheol.season.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 재료 상세의 하위 목록(월·산지·레시피·챌린지) 조회 결과를 담는 범용 행.
 * 쿼리마다 쓰는 필드만 채워진다.
 */
public class IngredientLinkRow {

    private Integer month;
    private String sourceUrl;
    private Long regionId;
    private String sidoName;
    private String sigunguName;
    private BigDecimal latitude;
    private BigDecimal longitude;
    private Long id;
    private String title;
    private String imageUrl;
    private LocalDate endDate;

    public Integer getMonth() { return month; }
    public void setMonth(Integer month) { this.month = month; }
    public String getSourceUrl() { return sourceUrl; }
    public void setSourceUrl(String sourceUrl) { this.sourceUrl = sourceUrl; }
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
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getImageUrl() { return imageUrl; }
    public void setImageUrl(String imageUrl) { this.imageUrl = imageUrl; }
    public LocalDate getEndDate() { return endDate; }
    public void setEndDate(LocalDate endDate) { this.endDate = endDate; }
}
