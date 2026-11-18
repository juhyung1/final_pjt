package com.jecheol.recipe.mapper;

import com.jecheol.recipe.dto.IngredientNameRow;
import com.jecheol.recipe.dto.LineWrite;
import com.jecheol.recipe.dto.MyRecipeSummary;
import com.jecheol.recipe.dto.RecipeRow;
import com.jecheol.recipe.dto.RecipeWrite;
import com.jecheol.recipe.dto.StepWrite;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import java.util.Collection;
import java.util.List;

/** 내 레시피북. SQL: resources/mappers/recipe/MyRecipeMapper.xml */
@Mapper
public interface MyRecipeMapper {

    long countByOwner(@Param("ownerId") Long ownerId);

    /** 최근 수정순 */
    List<MyRecipeSummary> findPageByOwner(@Param("ownerId") Long ownerId,
                                          @Param("offset") int offset, @Param("size") int size);

    /** 내 개인 레시피만. 남의 것·공개 레시피는 null */
    RecipeRow findOwned(@Param("recipeId") Long recipeId, @Param("ownerId") Long ownerId);

    /** 원본(공개 레시피 또는 내 레시피) 머리를 개인 레시피로 복사. w.recipeId 에 새 ID */
    int copyRecipe(@Param("w") RecipeWrite w);

    int copyLines(@Param("newId") Long newId, @Param("sourceId") Long sourceId);

    int copySteps(@Param("newId") Long newId, @Param("sourceId") Long sourceId);

    int insertRecipe(@Param("w") RecipeWrite w);

    int updateRecipe(@Param("w") RecipeWrite w);

    int deleteLines(@Param("recipeId") Long recipeId);

    int deleteSteps(@Param("recipeId") Long recipeId);

    int insertLines(@Param("recipeId") Long recipeId, @Param("lines") List<LineWrite> lines);

    int insertSteps(@Param("recipeId") Long recipeId, @Param("steps") List<StepWrite> steps);

    int deleteOwned(@Param("recipeId") Long recipeId, @Param("ownerId") Long ownerId);

    /** 표준명 + 별칭 전체 (수백 건) */
    List<IngredientNameRow> findIngredientNames();

    int countIngredients(@Param("ids") Collection<Long> ids);
}
