package com.jecheol.recipe.service;

import com.jecheol.recipe.dto.AllergyProfile;
import com.jecheol.recipe.dto.AllergyResult;
import com.jecheol.recipe.dto.RecipeLineRow;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * ALL-01 알레르기 판정 (data/README.md '알레르기 판정 규칙').
 * - 재료가 회원 알레르기와 연결돼 있으면 CONTAINS (가공품 REVIEW 연결도 보수적으로 포함)
 * - 연결은 없지만 재료가 UNREVIEWED 이거나 레시피 재료가 미매핑이면 NEEDS_CHECK
 * - 그 외 NO_MATCH
 * 필수 여부와 관계없이 모든 재료 줄을 본다(양념 소량도 알레르기 반응이 날 수 있음).
 * 알레르기를 '없음'으로 설정한 회원(빈 목록)은 확인 대상이 없으므로 NO_MATCH.
 */
public final class AllergyJudge {

    public static final String NOTICE = "사용할 제품의 표시사항을 확인하세요.";

    private AllergyJudge() {
    }

    public static AllergyResult judge(List<RecipeLineRow> lines, AllergyProfile profile) {
        if (!profile.configured()) {
            return AllergyResult.notConfigured();
        }
        if (profile.allergenIds().isEmpty()) {
            return new AllergyResult(AllergyResult.APPLIED, AllergyResult.NO_MATCH, List.of(), List.of(), NOTICE);
        }

        Set<AllergyResult.Match> matches = new LinkedHashSet<>();
        Set<String> needsCheck = new LinkedHashSet<>();

        for (RecipeLineRow line : lines) {
            if (!line.isMapped()) {
                needsCheck.add(line.getNameRaw());
                continue;
            }
            boolean hit = false;
            for (Long allergenId : line.allergenIds()) {
                if (profile.allergenIds().contains(allergenId)) {
                    String allergenName = profile.allergenNames().getOrDefault(allergenId, "알레르기 " + allergenId);
                    matches.add(new AllergyResult.Match(allergenName, line.getNameRaw()));
                    hit = true;
                }
            }
            if (!hit && line.isUnreviewed()) {
                needsCheck.add(line.getNameRaw());
            }
        }

        String verdict = !matches.isEmpty() ? AllergyResult.CONTAINS
                : !needsCheck.isEmpty() ? AllergyResult.NEEDS_CHECK
                : AllergyResult.NO_MATCH;
        return new AllergyResult(AllergyResult.APPLIED, verdict,
                new ArrayList<>(matches), new ArrayList<>(needsCheck), NOTICE);
    }
}
