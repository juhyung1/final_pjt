package com.jecheol.recipe.dto;

import java.util.Set;

/**
 * 후보 레시피 조건. 셋 다 비면 전체 공개 레시피.
 * - ingredientId: 이 재료를 쓰는 레시피
 * - q: 제목 부분 일치 (LIKE 이스케이프된 값)
 * - ownedIds: ingredientId·q 가 모두 없을 때만 후보 조건으로 쓴다(보유 재료 중 하나라도 쓰는 레시피)
 */
public record RecipeSearchCondition(Long ingredientId, String q, Set<Long> ownedIds) {

    public boolean useOwnedAsCandidate() {
        return ingredientId == null && q == null && !ownedIds.isEmpty();
    }
}
