package com.jecheol.season.controller;

import com.jecheol.season.dto.IngredientDetailResponse;
import com.jecheol.season.dto.IngredientOption;
import com.jecheol.season.service.IngredientService;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 재료 상세·자동완성 (docs/api-contract.md 3장). */
@RestController
@RequestMapping("/api/ingredients")
public class IngredientController {

    private final IngredientService ingredientService;

    public IngredientController(IngredientService ingredientService) {
        this.ingredientService = ingredientService;
    }

    @GetMapping("/{id}")
    public IngredientDetailResponse findDetail(@PathVariable Long id) {
        return ingredientService.findDetail(id);
    }

    @GetMapping
    public List<IngredientOption> search(
            @RequestParam(required = false) @Size(max = 50, message = "50자 이하") String q) {
        return ingredientService.search(q);
    }
}
