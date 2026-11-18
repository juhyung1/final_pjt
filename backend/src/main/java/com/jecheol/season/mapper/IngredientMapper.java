package com.jecheol.season.mapper;

import com.jecheol.season.dto.IngredientLinkRow;
import com.jecheol.season.dto.IngredientRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.time.LocalDate;
import java.util.List;

/** SQL: resources/mappers/season/IngredientMapper.xml */
@Mapper
public interface IngredientMapper {

    IngredientRow findById(@Param("id") Long id);

    List<IngredientLinkRow> findMonths(@Param("id") Long id);

    List<IngredientLinkRow> findRegions(@Param("id") Long id);

    /** 이 재료를 쓰는 공개 레시피 (필수 재료로 쓰는 것 먼저). */
    List<IngredientLinkRow> findRecipes(@Param("id") Long id, @Param("limit") int limit);

    /** 이 재료가 대상인, 아직 끝나지 않은 챌린지. */
    List<IngredientLinkRow> findOpenChallenges(@Param("id") Long id, @Param("today") LocalDate today);

    /** 표준명·별칭 부분 일치. 앞부분 일치·짧은 이름 먼저. q는 LIKE 이스케이프된 값. */
    List<IngredientRow> search(@Param("q") String q, @Param("limit") int limit);
}
