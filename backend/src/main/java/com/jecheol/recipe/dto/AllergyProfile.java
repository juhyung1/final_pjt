package com.jecheol.recipe.dto;

import java.util.Map;
import java.util.Set;

/**
 * 판정에 쓰는 회원 알레르기 정보.
 * configured=false(비로그인·미설정)면 판정하지 않는다. allergenNames 는 id → 화면 이름.
 */
public record AllergyProfile(boolean configured, Set<Long> allergenIds, Map<Long, String> allergenNames) {

    public static AllergyProfile none() {
        return new AllergyProfile(false, Set.of(), Map.of());
    }
}
