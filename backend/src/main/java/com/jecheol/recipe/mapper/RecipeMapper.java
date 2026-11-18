package com.jecheol.recipe.mapper;

import com.jecheol.recipe.dto.RecipeLineRow;
import com.jecheol.recipe.dto.RecipeRow;
import com.jecheol.recipe.dto.RecipeSearchCondition;
import com.jecheol.recipe.dto.RecipeStepRow;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

/** SQL: resources/mappers/recipe/RecipeMapper.xml */
@Mapper
public interface RecipeMapper {

    /** 공개 레시피 후보 (recipeId 오름차순). */
    List<RecipeRow> findPublicCandidates(@Param("c") RecipeSearchCondition condition);

    /** 여러 레시피의 재료 줄 + 표준명·검토 상태·알레르기 ID (recipeId, lineNo 순). */
    List<RecipeLineRow> findLines(@Param("recipeIds") Collection<Long> recipeIds);

    RecipeRow findById(@Param("recipeId") Long recipeId);

    List<RecipeStepRow> findSteps(@Param("recipeId") Long recipeId);
}
