package com.jecheol.recipe.controller;

import com.jecheol.global.security.LoginUser;
import com.jecheol.recipe.dto.RecipeDetail;
import com.jecheol.recipe.dto.RecipeSearchResult;
import com.jecheol.recipe.service.RecipeService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 레시피 조회·기본 추천 (docs/api-contract.md 4장). 공개 API지만 로그인 상태면 알레르기를 적용한다.
 * 비로그인이면 me 는 null.
 */
@RestController
@RequestMapping("/api/recipes")
public class RecipeController {

    private final RecipeService recipeService;

    public RecipeController(RecipeService recipeService) {
        this.recipeService = recipeService;
    }

    @GetMapping
    public RecipeSearchResult search(
            @RequestParam(required = false) Long ingredientId,
            @RequestParam(required = false) @Size(max = 50, message = "50자 이하") String q,
            @RequestParam(required = false) @Size(max = 50, message = "50개 이하") List<Long> ownedIds,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size,
            @AuthenticationPrincipal LoginUser me) {
        return recipeService.search(ingredientId, q, ownedIds, page, size, me);
    }

    @GetMapping("/{id}")
    public RecipeDetail findOne(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        return recipeService.findPublic(id, me);
    }
}
