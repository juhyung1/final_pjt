package com.ssafy.jobslab.domain.experience.skilltag;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** API 명세 2.2 경험의 역량 추천 조회·수락·거절 (B1). 추천을 만드는 요청은 POST /api/ai-jobs (feature=SKILL_TAG). */
@Tag(name = "경험 기록")
@RestController
@RequestMapping("/api/experiences/{experienceId}/skill-tags")
public class SkillTagController {
    private final SkillTagService service;
    private final CurrentUser currentUser;
    public SkillTagController(SkillTagService service, CurrentUser currentUser) {
        this.service = service; this.currentUser = currentUser;
    }

    @Operation(summary = "역량 추천 조회", description = "가장 최근 SKILL_TAG 작업의 추천만 준다. stale=true 면 추천을 받은 뒤 경험이 고쳐진 것이라 수락할 수 없다(409 SUGGESTION_STALE). 남의 경험은 404.")
    @GetMapping
    public SkillTagService.Suggestions get(Authentication auth, @PathVariable long experienceId) {
        return service.get(currentUser.requireId(auth), experienceId);
    }

    @Operation(summary = "역량 추천 수락·거절", description = "decision=ACCEPTED 면 경험에 역량 태그를 붙이고(level 생략 시 추천 수준) 이미 있으면 수준만 바꾼다. REJECTED 는 기록만. "
            + "400 INVALID_DECISION·INVALID_LEVEL, 404 EXPERIENCE_NOT_FOUND·SKILL_TAG_SUGGESTION_NOT_FOUND, 409 SUGGESTION_ALREADY_DECIDED·SUGGESTION_STALE.")
    @PatchMapping("/{suggestionId}")
    public SkillTagService.Item decide(Authentication auth, @PathVariable long experienceId, @PathVariable long suggestionId,
            @RequestBody(required = false) SkillTagService.DecisionRequest request) {
        return service.decide(currentUser.requireId(auth), experienceId, suggestionId, request);
    }
}
