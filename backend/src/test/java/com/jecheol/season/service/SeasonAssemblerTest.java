package com.jecheol.season.service;

import com.jecheol.season.dto.SeasonResponse;
import com.jecheol.season.dto.SeasonRow;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** 계획서 3장 '월별 응답 예시' 검산: 재료 A(산지 2곳) + 재료 B(산지 없음) → 목록 2, 마커 2 */
class SeasonAssemblerTest {

    @Test
    void 산지가_여러_곳인_재료는_한_번만_나오고_regions에_모인다() {
        List<SeasonRow> rows = List.of(
                row(10L, "예시 재료 A", 1L),
                row(10L, "예시 재료 A", 2L),
                row(20L, "예시 재료 B", null));

        SeasonResponse res = SeasonAssembler.assemble(11, rows);

        assertThat(res.month()).isEqualTo(11);
        assertThat(res.ingredients()).hasSize(2);
        assertThat(res.ingredients().get(0).regions()).extracting(SeasonResponse.Region::regionId)
                .containsExactly(1L, 2L);
        assertThat(res.ingredients().get(1).regions()).isEmpty();
    }

    @Test
    void 빈_달은_빈_배열() {
        SeasonResponse res = SeasonAssembler.assemble(12, List.of());

        assertThat(res.month()).isEqualTo(12);
        assertThat(res.ingredients()).isEmpty();
    }

    private static SeasonRow row(Long ingredientId, String name, Long regionId) {
        SeasonRow r = new SeasonRow();
        r.setIngredientId(ingredientId);
        r.setName(name);
        r.setMonthSourceUrl("https://example.org/month/" + ingredientId);
        if (regionId != null) {
            r.setRegionId(regionId);
            r.setSidoName("예시도");
            r.setSigunguName("예시 지역 " + regionId);
            r.setLatitude(new BigDecimal("35.0"));
            r.setLongitude(new BigDecimal("127.0"));
            r.setRegionSourceUrl("https://example.org/area/" + regionId);
        }
        return r;
    }
}
