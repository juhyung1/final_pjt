package com.jecheol.recipe.dto;

import java.util.List;

/**
 * 레시피 1건의 알레르기 판정 (docs/api-contract.md 4장 RecipeDetail.allergy, ALL-01).
 * filter: NOT_CONFIGURED | APPLIED, verdict: CONTAINS | NEEDS_CHECK | NO_MATCH (미설정이면 null)
 */
public record AllergyResult(
        String filter,
        String verdict,
        List<Match> matches,
        List<String> needsCheck,
        String notice
) {

    public static final String NOT_CONFIGURED = "NOT_CONFIGURED";
    public static final String APPLIED = "APPLIED";
    public static final String CONTAINS = "CONTAINS";
    public static final String NEEDS_CHECK = "NEEDS_CHECK";
    public static final String NO_MATCH = "NO_MATCH";

    public static AllergyResult notConfigured() {
        return new AllergyResult(NOT_CONFIGURED, null, List.of(), List.of(), null);
    }

    public boolean excludedFromList() {
        return CONTAINS.equals(verdict) || NEEDS_CHECK.equals(verdict);
    }

    public record Match(String allergen, String ingredientName) {
    }
}
