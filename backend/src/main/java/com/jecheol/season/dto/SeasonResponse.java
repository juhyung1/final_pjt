package com.jecheol.season.dto;

import java.math.BigDecimal;
import java.util.List;

/** GET /api/seasons?month= 응답 (docs/api-contract.md 3장). */
public record SeasonResponse(int month, List<Ingredient> ingredients) {

    public record Ingredient(
            Long ingredientId,
            String name,
            String category,
            String imageUrl,
            String monthSourceUrl,
            List<Region> regions
    ) {
    }

    public record Region(
            Long regionId,
            String sido,
            String sigungu,
            BigDecimal lat,
            BigDecimal lng,
            String sourceUrl
    ) {
    }
}
