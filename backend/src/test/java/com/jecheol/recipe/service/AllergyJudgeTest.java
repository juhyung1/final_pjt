package com.jecheol.recipe.service;

import com.jecheol.recipe.dto.AllergyProfile;
import com.jecheol.recipe.dto.AllergyResult;
import com.jecheol.recipe.dto.RecipeLineRow;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** ALL-01 판정 규칙 (data/README.md). EGG=1, WHEAT=6, SOYBEAN=5 */
class AllergyJudgeTest {

    static final Map<Long, String> NAMES = Map.of(1L, "알류(달걀)", 5L, "대두", 6L, "밀");

    static RecipeLineRow line(String name, Long ingredientId, String review, String allergens) {
        return new RecipeLineRow(1L, 1, name, ingredientId, name, true, review, allergens);
    }

    static AllergyProfile egg() {
        return new AllergyProfile(true, Set.of(1L), NAMES);
    }

    @Test
    void 미설정이면_판정하지_않는다() {
        AllergyResult r = AllergyJudge.judge(List.of(line("달걀", 69L, "REVIEWED", "1")), AllergyProfile.none());

        assertThat(r.filter()).isEqualTo("NOT_CONFIGURED");
        assertThat(r.verdict()).isNull();
        assertThat(r.excludedFromList()).isFalse();
    }

    @Test
    void 연결된_알레르기가_있으면_CONTAINS() {
        AllergyResult r = AllergyJudge.judge(List.of(
                line("연근", 100L, "REVIEWED", null),
                line("달걀", 69L, "REVIEWED", "1")), egg());

        assertThat(r.verdict()).isEqualTo("CONTAINS");
        assertThat(r.matches()).containsExactly(new AllergyResult.Match("알류(달걀)", "달걀"));
        assertThat(r.excludedFromList()).isTrue();
    }

    @Test
    void 미매핑_재료나_UNREVIEWED_가공품은_NEEDS_CHECK() {
        AllergyResult r = AllergyJudge.judge(List.of(
                line("연근", 100L, "REVIEWED", null),
                line("비법 소스", null, null, null),
                line("간장", 1010L, "UNREVIEWED", "5,6")), egg());

        assertThat(r.verdict()).isEqualTo("NEEDS_CHECK");
        assertThat(r.needsCheck()).containsExactly("비법 소스", "간장");
        assertThat(r.excludedFromList()).isTrue();
    }

    @Test
    void 포함과_확인필요가_같이_있으면_CONTAINS가_우선() {
        AllergyResult r = AllergyJudge.judge(List.of(
                line("달걀", 69L, "REVIEWED", "1"),
                line("비법 소스", null, null, null)), egg());

        assertThat(r.verdict()).isEqualTo("CONTAINS");
        assertThat(r.needsCheck()).containsExactly("비법 소스");
    }

    @Test
    void 검토된_재료만_있고_일치가_없으면_NO_MATCH() {
        AllergyResult r = AllergyJudge.judge(List.of(
                line("연근", 100L, "REVIEWED", null),
                line("밀가루", 1003L, "REVIEWED", "6")), egg());

        assertThat(r.verdict()).isEqualTo("NO_MATCH");
        assertThat(r.excludedFromList()).isFalse();
    }

    @Test
    void 알레르기_없음으로_설정한_회원은_NO_MATCH() {
        AllergyResult r = AllergyJudge.judge(List.of(line("비법 소스", null, null, null)),
                new AllergyProfile(true, Set.of(), NAMES));

        assertThat(r.filter()).isEqualTo("APPLIED");
        assertThat(r.verdict()).isEqualTo("NO_MATCH");
    }
}
