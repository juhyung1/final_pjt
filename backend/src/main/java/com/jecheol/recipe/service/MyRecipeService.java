package com.jecheol.recipe.service;

import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import com.jecheol.recipe.dto.LineWrite;
import com.jecheol.recipe.dto.MyRecipeSummary;
import com.jecheol.recipe.dto.RecipeDetail;
import com.jecheol.recipe.dto.RecipeForm;
import com.jecheol.recipe.dto.RecipeRow;
import com.jecheol.recipe.dto.RecipeWrite;
import com.jecheol.recipe.dto.StepWrite;
import com.jecheol.recipe.mapper.MyRecipeMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * 내 레시피북 (docs/api-contract.md 5장).
 * 남의 레시피·공개 레시피는 모두 404 로 응답해 존재 여부를 숨긴다.
 */
@Service
@Transactional
public class MyRecipeService {

    private final MyRecipeMapper myRecipeMapper;
    private final RecipeService recipeService;
    private final AllergyProfileReader allergyProfileReader;

    public MyRecipeService(MyRecipeMapper myRecipeMapper, RecipeService recipeService,
                           AllergyProfileReader allergyProfileReader) {
        this.myRecipeMapper = myRecipeMapper;
        this.recipeService = recipeService;
        this.allergyProfileReader = allergyProfileReader;
    }

    @Transactional(readOnly = true)
    public PageResponse<MyRecipeSummary> list(LoginUser me, int page, int size) {
        long total = myRecipeMapper.countByOwner(me.userId());
        List<MyRecipeSummary> items = myRecipeMapper.findPageByOwner(me.userId(), (page - 1) * size, size);
        return PageResponse.of(items, page, size, total);
    }

    @Transactional(readOnly = true)
    public RecipeDetail get(LoginUser me, Long recipeId) {
        return detailOf(me, owned(me, recipeId));
    }

    public RecipeDetail copy(LoginUser me, Long sourceRecipeId) {
        RecipeWrite w = new RecipeWrite();
        w.setOwnerId(me.userId());
        w.setSourceRecipeId(sourceRecipeId);
        if (myRecipeMapper.copyRecipe(w) == 0) {
            throw new BusinessException(ErrorCode.NOT_FOUND, "복사할 레시피를 찾을 수 없습니다.");
        }
        myRecipeMapper.copyLines(w.getRecipeId(), sourceRecipeId);
        myRecipeMapper.copySteps(w.getRecipeId(), sourceRecipeId);
        return get(me, w.getRecipeId());
    }

    public RecipeDetail create(LoginUser me, RecipeForm form) {
        List<LineWrite> lines = toLines(form);
        RecipeWrite w = toWrite(me, form, lines);
        myRecipeMapper.insertRecipe(w);
        writeChildren(w.getRecipeId(), lines, form);
        return get(me, w.getRecipeId());
    }

    public RecipeDetail update(LoginUser me, Long recipeId, RecipeForm form) {
        owned(me, recipeId);
        List<LineWrite> lines = toLines(form);
        RecipeWrite w = toWrite(me, form, lines);
        w.setRecipeId(recipeId);
        myRecipeMapper.updateRecipe(w);
        myRecipeMapper.deleteLines(recipeId);
        myRecipeMapper.deleteSteps(recipeId);
        writeChildren(recipeId, lines, form);
        return get(me, recipeId);
    }

    public void delete(LoginUser me, Long recipeId) {
        if (myRecipeMapper.deleteOwned(recipeId, me.userId()) == 0) {
            throw notFound();
        }
    }

    // ---- 내부 ----

    private RecipeRow owned(LoginUser me, Long recipeId) {
        RecipeRow row = myRecipeMapper.findOwned(recipeId, me.userId());
        if (row == null) {
            throw notFound();
        }
        return row;
    }

    private RecipeDetail detailOf(LoginUser me, RecipeRow row) {
        return recipeService.toDetail(row, allergyProfileReader.read(me));
    }

    /** 재료 줄 변환: 지정한 ingredientId 는 존재 확인, 없으면 이름으로 매핑 시도 */
    private List<LineWrite> toLines(RecipeForm form) {
        Set<Long> given = new LinkedHashSet<>();
        form.ingredients().stream().map(RecipeForm.Line::ingredientId).filter(Objects::nonNull).forEach(given::add);
        if (!given.isEmpty() && myRecipeMapper.countIngredients(given) != given.size()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "없는 재료 ID가 있습니다.");
        }

        IngredientNameMatcher matcher = null;
        List<LineWrite> lines = new ArrayList<>();
        int no = 1;
        for (RecipeForm.Line l : form.ingredients()) {
            Long ingredientId = l.ingredientId();
            if (ingredientId == null) {
                if (matcher == null) {
                    matcher = new IngredientNameMatcher(myRecipeMapper.findIngredientNames());
                }
                ingredientId = matcher.match(l.name());
            }
            lines.add(new LineWrite(no++, l.name().strip(), blankToNull(l.amount()), ingredientId,
                    l.isRequired(), blankToNull(l.section())));
        }
        return lines;
    }

    private RecipeWrite toWrite(LoginUser me, RecipeForm form, List<LineWrite> lines) {
        RecipeWrite w = new RecipeWrite();
        w.setOwnerId(me.userId());
        w.setTitle(form.title().strip());
        w.setServingsText(blankToNull(form.servingsText()));
        w.setImageUrl(blankToNull(form.imageUrl()));
        w.setTip(blankToNull(form.tip()));
        // 필수 재료가 전부 매핑돼야 부족 재료 계산 가능
        w.setMappingComplete(lines.stream().filter(LineWrite::required).allMatch(l -> l.ingredientId() != null));
        return w;
    }

    private void writeChildren(Long recipeId, List<LineWrite> lines, RecipeForm form) {
        myRecipeMapper.insertLines(recipeId, lines);
        List<StepWrite> steps = new ArrayList<>();
        int no = 1;
        for (RecipeForm.StepLine s : form.steps()) {
            steps.add(new StepWrite(no++, s.description().strip(), blankToNull(s.imageUrl())));
        }
        myRecipeMapper.insertSteps(recipeId, steps);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.strip();
    }

    private static BusinessException notFound() {
        return new BusinessException(ErrorCode.NOT_FOUND, "레시피를 찾을 수 없습니다.");
    }
}
