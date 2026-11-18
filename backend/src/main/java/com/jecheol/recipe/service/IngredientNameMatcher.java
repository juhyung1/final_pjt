package com.jecheol.recipe.service;

import com.jecheol.recipe.dto.IngredientNameRow;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * 개인 레시피 재료명 → ingredientId 매핑 (docs/api-contract.md 5장 '표준명·별칭으로 매핑 시도').
 * 공백을 뺀 정확 일치만 본다. 부분 일치는 '겨잣가루 → 잣' 같은 오매칭이 생겨 쓰지 않는다.
 * 못 찾으면 null(알레르기 '확인 필요' 대상).
 */
public final class IngredientNameMatcher {

    private final Map<String, Long> dictionary = new HashMap<>();

    public IngredientNameMatcher(List<IngredientNameRow> rows) {
        // 표준명이 먼저 오도록 조회하므로 같은 키면 먼저 들어온 값을 유지
        for (IngredientNameRow row : rows) {
            dictionary.putIfAbsent(normalize(row.getName()), row.getIngredientId());
        }
    }

    public Long match(String name) {
        return name == null ? null : dictionary.get(normalize(name));
    }

    static String normalize(String s) {
        return s.replaceAll("\\s+", "");
    }
}
