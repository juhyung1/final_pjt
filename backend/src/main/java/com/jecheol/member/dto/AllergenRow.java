package com.jecheol.member.dto;

/** GET /api/allergens 한 항목. */
public class AllergenRow {

    private Long allergenId;
    private String code;
    private String name;

    public Long getAllergenId() { return allergenId; }
    public void setAllergenId(Long allergenId) { this.allergenId = allergenId; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
}
