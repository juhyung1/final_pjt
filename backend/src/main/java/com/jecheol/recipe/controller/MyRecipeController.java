package com.jecheol.recipe.controller;

import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import com.jecheol.recipe.dto.MyRecipeCreateRequest;
import com.jecheol.recipe.dto.MyRecipeSummary;
import com.jecheol.recipe.dto.RecipeDetail;
import com.jecheol.recipe.dto.RecipeForm;
import com.jecheol.recipe.service.MyRecipeService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Valid;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;

/** 내 레시피북 (docs/api-contract.md 5장). 전부 로그인 필요(SecurityConfig /api/** authenticated). */
@RestController
@RequestMapping("/api/me/recipes")
public class MyRecipeController {

    private final MyRecipeService myRecipeService;
    private final Validator validator;

    public MyRecipeController(MyRecipeService myRecipeService, Validator validator) {
        this.myRecipeService = myRecipeService;
        this.validator = validator;
    }

    @GetMapping
    public PageResponse<MyRecipeSummary> list(
            @AuthenticationPrincipal LoginUser me,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size) {
        return myRecipeService.list(me, page, size);
    }

    /** 복사 {sourceRecipeId} 또는 새 작성 RecipeForm */
    @PostMapping
    public ResponseEntity<RecipeDetail> create(@AuthenticationPrincipal LoginUser me,
                                               @RequestBody MyRecipeCreateRequest req) {
        RecipeDetail body;
        if (req.isCopy()) {
            body = myRecipeService.copy(me, req.sourceRecipeId());
        } else {
            RecipeForm form = req.toForm();
            Set<ConstraintViolation<RecipeForm>> violations = validator.validate(form);
            if (!violations.isEmpty()) {
                throw new ConstraintViolationException(violations);
            }
            body = myRecipeService.create(me, form);
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @GetMapping("/{id}")
    public RecipeDetail get(@AuthenticationPrincipal LoginUser me, @PathVariable Long id) {
        return myRecipeService.get(me, id);
    }

    @PutMapping("/{id}")
    public RecipeDetail update(@AuthenticationPrincipal LoginUser me, @PathVariable Long id,
                               @Valid @RequestBody RecipeForm form) {
        return myRecipeService.update(me, id, form);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal LoginUser me, @PathVariable Long id) {
        myRecipeService.delete(me, id);
        return ResponseEntity.noContent().build();
    }
}
