package com.jecheol.season.service;

import com.jecheol.season.dto.SeasonResponse;
import com.jecheol.season.dto.SeasonRow;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 평평한 SQL 행(재료 × 산지)을 재료 1건 + regions[] 로 묶는다.
 * 스프링 의존성 없는 순수 로직이라 단위 테스트가 쉽다.
 */
public final class SeasonAssembler {

    private SeasonAssembler() {
    }

    public static SeasonResponse assemble(int month, List<SeasonRow> rows) {
        Map<Long, SeasonRow> heads = new LinkedHashMap<>();
        Map<Long, List<SeasonResponse.Region>> regions = new LinkedHashMap<>();

        for (SeasonRow row : rows) {
            heads.putIfAbsent(row.getIngredientId(), row);
            List<SeasonResponse.Region> list = regions.computeIfAbsent(row.getIngredientId(), k -> new ArrayList<>());
            if (row.getRegionId() != null && list.stream().noneMatch(r -> r.regionId().equals(row.getRegionId()))) {
                list.add(new SeasonResponse.Region(
                        row.getRegionId(), row.getSidoName(), row.getSigunguName(),
                        row.getLatitude(), row.getLongitude(), row.getRegionSourceUrl()));
            }
        }

        List<SeasonResponse.Ingredient> ingredients = heads.values().stream()
                .map(h -> new SeasonResponse.Ingredient(
                        h.getIngredientId(), h.getName(), h.getCategory(), h.getImageUrl(),
                        h.getMonthSourceUrl(), List.copyOf(regions.get(h.getIngredientId()))))
                .toList();

        return new SeasonResponse(month, ingredients);
    }
}
