package com.jecheol.season.service;

import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.season.dto.IngredientDetailResponse;
import com.jecheol.season.dto.IngredientLinkRow;
import com.jecheol.season.dto.IngredientOption;
import com.jecheol.season.dto.IngredientRow;
import com.jecheol.season.dto.SeasonResponse;
import com.jecheol.season.mapper.IngredientMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class IngredientService {

    static final int RECIPE_LIMIT = 12;
    static final int SEARCH_LIMIT = 20;
    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private final IngredientMapper ingredientMapper;

    public IngredientService(IngredientMapper ingredientMapper) {
        this.ingredientMapper = ingredientMapper;
    }

    public IngredientDetailResponse findDetail(Long id) {
        IngredientRow head = ingredientMapper.findById(id);
        if (head == null) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "재료를 찾을 수 없습니다.");
        }

        List<IngredientLinkRow> months = ingredientMapper.findMonths(id);
        List<SeasonResponse.Region> regions = ingredientMapper.findRegions(id).stream()
                .map(r -> new SeasonResponse.Region(r.getRegionId(), r.getSidoName(), r.getSigunguName(),
                        r.getLatitude(), r.getLongitude(), r.getSourceUrl()))
                .toList();
        List<IngredientDetailResponse.RecipeItem> recipes = ingredientMapper.findRecipes(id, RECIPE_LIMIT).stream()
                .map(r -> new IngredientDetailResponse.RecipeItem(r.getId(), r.getTitle(), r.getImageUrl()))
                .toList();
        List<IngredientDetailResponse.ChallengeItem> challenges =
                ingredientMapper.findOpenChallenges(id, LocalDate.now(KST)).stream()
                        .map(c -> new IngredientDetailResponse.ChallengeItem(c.getId(), c.getTitle(), c.getEndDate()))
                        .toList();

        return new IngredientDetailResponse(
                head.getIngredientId(), head.getName(), head.getCategory(), head.getDescription(), head.getImageUrl(),
                months.stream().map(IngredientLinkRow::getMonth).toList(),
                months.stream()
                        .map(m -> new IngredientDetailResponse.MonthSource(m.getMonth(), m.getSourceUrl()))
                        .toList(),
                regions, recipes, challenges);
    }

    /** 빈 검색어는 빈 목록. LIKE 특수문자(%, _)는 글자 그대로 찾도록 이스케이프한다. */
    public List<IngredientOption> search(String q) {
        String keyword = q == null ? "" : q.strip();
        if (keyword.isEmpty()) {
            return List.of();
        }
        return ingredientMapper.search(escapeLike(keyword), SEARCH_LIMIT).stream()
                .map(r -> new IngredientOption(r.getIngredientId(), r.getName()))
                .toList();
    }

    static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
