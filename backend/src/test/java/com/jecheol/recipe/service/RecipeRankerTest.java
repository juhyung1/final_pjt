package com.jecheol.recipe.service;

import com.jecheol.recipe.dto.RecipeLineRow;
import com.jecheol.recipe.dto.RecipeRow;
import com.jecheol.recipe.dto.RecipeSearchResult;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** REC-01 계획서 검산 예시: 연근(10)·달걀(20) 보유 */
class RecipeRankerTest {

    static RecipeRow recipe(long id, boolean complete) {
        RecipeRow r = new RecipeRow();
        r.setRecipeId(id);
        r.setTitle("레시피" + id);
        r.setMappingComplete(complete);
        return r;
    }

    static RecipeLineRow line(long recipeId, String name, Long ingredientId, boolean required) {
        return new RecipeLineRow(recipeId, 1, name, ingredientId, name, required, "REVIEWED", null);
    }

    static final Set<Long> OWNED = Set.of(10L, 20L);

    @Test
    void 필수_재료_중_보유하지_않은_것만_부족으로_센다() {
        RecipeSearchResult.Item item = RecipeRanker.toItem(recipe(102, true), List.of(
                line(102, "연근", 10L, true),
                line(102, "달걀", 20L, true),
                line(102, "밀가루", 30L, true),
                line(102, "소금", 40L, false)), OWNED);

        assertThat(item.missingIngredients()).containsExactly("밀가루");
        assertThat(item.missingCount()).isEqualTo(1);
    }

    @Test
    void 같은_재료가_여러_줄이면_한_번만_센다() {
        RecipeSearchResult.Item item = RecipeRanker.toItem(recipe(1, true), List.of(
                line(1, "간장", 50L, true),
                line(1, "간장", 50L, true)), OWNED);

        assertThat(item.missingCount()).isEqualTo(1);
    }

    @Test
    void 물_소금_같은_기본_재료는_가진_것으로_보고_세지_않는다() {
        RecipeSearchResult.Item item = RecipeRanker.toItem(recipe(103, true), List.of(
                line(103, "연근", 10L, true),
                line(103, "물", 1110L, true),
                line(103, "소금", 1101L, true),
                line(103, "식용유", 1105L, true),
                line(103, "간장", 50L, true)), OWNED);

        assertThat(item.missingIngredients()).containsExactly("간장");
        assertThat(item.missingCount()).isEqualTo(1);
    }

    @Test
    void 매핑_불완전이면_부족_필드는_null() {
        RecipeSearchResult.Item item = RecipeRanker.toItem(recipe(7, false),
                List.of(line(7, "비법 소스", null, true)), OWNED);

        assertThat(item.mappingComplete()).isFalse();
        assertThat(item.missingIngredients()).isNull();
        assertThat(item.missingCount()).isNull();
    }

    @Test
    void 부족수_오름차순_ID_오름차순_매핑불완전은_뒤로() {
        List<RecipeSearchResult.Item> sorted = RecipeRanker.sort(List.of(
                new RecipeSearchResult.Item(5L, "", null, false, null, null),
                new RecipeSearchResult.Item(101L, "", null, true, List.of("간장", "설탕"), 2),
                new RecipeSearchResult.Item(3L, "", null, false, null, null),
                new RecipeSearchResult.Item(102L, "", null, true, List.of("밀가루"), 1),
                new RecipeSearchResult.Item(100L, "", null, true, List.of("물", "소금"), 2)));

        assertThat(sorted).extracting(RecipeSearchResult.Item::recipeId).containsExactly(102L, 100L, 101L, 3L, 5L);
    }
}
