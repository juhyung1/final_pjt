package com.jecheol.recipe.service;

import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.security.LoginUser;
import com.jecheol.recipe.dto.AllergyProfile;
import com.jecheol.recipe.dto.AllergyResult;
import com.jecheol.recipe.dto.RecipeDetail;
import com.jecheol.recipe.dto.RecipeLineRow;
import com.jecheol.recipe.dto.RecipeRow;
import com.jecheol.recipe.dto.RecipeSearchCondition;
import com.jecheol.recipe.dto.RecipeSearchResult;
import com.jecheol.recipe.mapper.RecipeMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 레시피 조회·기본 추천 (docs/api-contract.md 4장).
 * 후보는 많아야 공개 레시피 전체(수백 건)라 한 번에 읽고 메모리에서 판정·정렬·페이징한다.
 */
@Service
@Transactional(readOnly = true)
public class RecipeService {

    private final RecipeMapper recipeMapper;
    private final AllergyProfileReader allergyProfileReader;

    public RecipeService(RecipeMapper recipeMapper, AllergyProfileReader allergyProfileReader) {
        this.recipeMapper = recipeMapper;
        this.allergyProfileReader = allergyProfileReader;
    }

    public RecipeSearchResult search(Long ingredientId, String q, Collection<Long> ownedIds,
                                     int page, int size, LoginUser me) {
        String keyword = q == null || q.isBlank() ? null : escapeLike(q.strip());
        Set<Long> owned = ownedIds == null ? Set.of() : new LinkedHashSet<>(ownedIds);
        AllergyProfile profile = allergyProfileReader.read(me);

        List<RecipeRow> candidates = recipeMapper.findPublicCandidates(
                new RecipeSearchCondition(ingredientId, keyword, owned));
        Map<Long, List<RecipeLineRow>> linesByRecipe = candidates.isEmpty() ? Map.of()
                : recipeMapper.findLines(candidates.stream().map(RecipeRow::getRecipeId).toList()).stream()
                        .collect(Collectors.groupingBy(RecipeLineRow::getRecipeId));

        List<RecipeSearchResult.Item> kept = new ArrayList<>();
        int excluded = 0;
        for (RecipeRow recipe : candidates) {
            List<RecipeLineRow> lines = linesByRecipe.getOrDefault(recipe.getRecipeId(), List.of());
            if (AllergyJudge.judge(lines, profile).excludedFromList()) {
                excluded++;
                continue;
            }
            kept.add(RecipeRanker.toItem(recipe, lines, owned));
        }

        List<RecipeSearchResult.Item> sorted = RecipeRanker.sort(kept);
        int from = Math.min((page - 1) * size, sorted.size());
        int to = Math.min(from + size, sorted.size());
        String filter = profile.configured() ? AllergyResult.APPLIED : AllergyResult.NOT_CONFIGURED;
        return new RecipeSearchResult(filter, excluded, page, size, sorted.size(), sorted.subList(from, to));
    }

    /** 공개 레시피만. 개인 레시피는 존재를 숨기려고 404. */
    public RecipeDetail findPublic(Long recipeId, LoginUser me) {
        RecipeRow recipe = recipeMapper.findById(recipeId);
        if (recipe == null || !"PUBLIC".equals(recipe.getType())) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "레시피를 찾을 수 없습니다.");
        }
        return toDetail(recipe, allergyProfileReader.read(me));
    }

    /** 내 레시피북에서도 같은 형식을 쓰도록 열어 둔다. */
    public RecipeDetail toDetail(RecipeRow recipe, AllergyProfile profile) {
        List<RecipeLineRow> lines = recipeMapper.findLines(List.of(recipe.getRecipeId()));
        List<RecipeDetail.Ingredient> ingredients = lines.stream()
                .map(l -> new RecipeDetail.Ingredient(l.getLineNo(), l.getNameRaw(), l.getAmountText(),
                        l.getIngredientId(), l.isRequired(), l.getSection()))
                .toList();
        List<RecipeDetail.Step> steps = recipeMapper.findSteps(recipe.getRecipeId()).stream()
                .map(s -> new RecipeDetail.Step(s.getStepNo(), s.getDescription(), s.getImageUrl()))
                .toList();
        return new RecipeDetail(recipe.getRecipeId(), recipe.getType(), recipe.getTitle(), recipe.getCookMethod(),
                recipe.getDishType(), recipe.getServingsText(), recipe.getImageUrl(), recipe.getSourceUrl(),
                recipe.getTip(), recipe.getSourceRecipeId(), ingredients, steps, AllergyJudge.judge(lines, profile));
    }

    static String escapeLike(String s) {
        return s.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
