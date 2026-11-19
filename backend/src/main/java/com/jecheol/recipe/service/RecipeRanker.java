package com.jecheol.recipe.service;

import com.jecheol.recipe.dto.RecipeLineRow;
import com.jecheol.recipe.dto.RecipeRow;
import com.jecheol.recipe.dto.RecipeSearchResult;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * REC-01 보유 재료 기준 부족 재료 계산·정렬 (docs/api-contract.md 4장 정렬 규칙).
 * - 부족 = is_required 재료 중 보유하지 않은 것 (같은 재료가 여러 줄이면 1개)
 * - 어느 집에나 있는 기본 재료(BASICS: 물·얼음·소금·후추·식용유)는 가진 것으로 보고 세지 않는다 (2026-11-19 결정)
 * - mappingComplete 후보: missingCount 오름차순 → recipeId 오름차순
 * - 그 뒤 매핑 불완전 후보(부족 필드 null): recipeId 오름차순
 */
public final class RecipeRanker {

    private static final Comparator<RecipeSearchResult.Item> ORDER = Comparator
            .comparing((RecipeSearchResult.Item i) -> !i.mappingComplete())
            .thenComparing(i -> i.missingCount() == null ? Integer.MAX_VALUE : i.missingCount())
            .thenComparing(RecipeSearchResult.Item::recipeId);

    /** 부족 계산에서 빼는 기본 재료 (재료 표준명). 원문 '굵은 소금'·'끓는 물' 등도 별칭으로 이 이름에 연결돼 있다. */
    public static final Set<String> BASICS = Set.of("물", "얼음", "소금", "후추", "식용유");

    private RecipeRanker() {
    }

    public static RecipeSearchResult.Item toItem(RecipeRow recipe, List<RecipeLineRow> lines, Set<Long> ownedIds) {
        if (!recipe.isMappingComplete()) {
            return new RecipeSearchResult.Item(recipe.getRecipeId(), recipe.getTitle(), recipe.getImageUrl(),
                    false, null, null);
        }
        Set<String> missing = new LinkedHashSet<>();
        for (RecipeLineRow line : lines) {
            if (line.isRequired() && !isBasic(line)
                    && (line.getIngredientId() == null || !ownedIds.contains(line.getIngredientId()))) {
                missing.add(line.displayName());
            }
        }
        return new RecipeSearchResult.Item(recipe.getRecipeId(), recipe.getTitle(), recipe.getImageUrl(),
                true, new ArrayList<>(missing), missing.size());
    }

    private static boolean isBasic(RecipeLineRow line) {
        return line.getIngredientId() != null && BASICS.contains(line.getIngredientName());
    }

    public static List<RecipeSearchResult.Item> sort(List<RecipeSearchResult.Item> items) {
        return items.stream().sorted(ORDER).toList();
    }
}
