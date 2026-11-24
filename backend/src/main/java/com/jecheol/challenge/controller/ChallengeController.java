package com.jecheol.challenge.controller;

import com.jecheol.challenge.dto.ChallengeCreateRequest;
import com.jecheol.challenge.dto.ChallengeResponses;
import com.jecheol.challenge.dto.ChallengeStatus;
import com.jecheol.challenge.service.ChallengeService;
import com.jecheol.community.dto.PostSummary;
import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import jakarta.validation.Valid;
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

/**
 * 챌린지 (docs/api-contract.md 7장).
 * 권한은 SecurityConfig: 목록·상세·후기 공개, 등록·삭제 ADMIN, 참여·달성도 로그인.
 */
@RestController
@RequestMapping("/api/challenges")
public class ChallengeController {

    private final ChallengeService challengeService;

    public ChallengeController(ChallengeService challengeService) {
        this.challengeService = challengeService;
    }

    @GetMapping
    public PageResponse<ChallengeResponses.Summary> list(
            @RequestParam(required = false) ChallengeStatus status,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size) {
        return challengeService.list(status, page, size);
    }

    @GetMapping("/{id}")
    public ChallengeResponses.Detail detail(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        return challengeService.detail(id, me);
    }

    @PostMapping
    public ResponseEntity<ChallengeResponses.Detail> create(@Valid @RequestBody ChallengeCreateRequest req,
                                                            @AuthenticationPrincipal LoginUser me) {
        return ResponseEntity.status(HttpStatus.CREATED).body(challengeService.create(req, me));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        challengeService.delete(id);
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/{id}/participants/me")
    public ChallengeResponses.Progress join(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        return challengeService.join(id, me);
    }

    @GetMapping("/{id}/progress/me")
    public ChallengeResponses.Progress progress(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        return challengeService.progress(id, me);
    }

    @GetMapping("/{id}/posts")
    public PageResponse<PostSummary> posts(
            @PathVariable Long id,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size) {
        return challengeService.posts(id, page, size);
    }
}
