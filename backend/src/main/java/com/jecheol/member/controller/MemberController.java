package com.jecheol.member.controller;

import com.jecheol.global.response.PageResponse;
import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.MemberProfile;
import com.jecheol.member.dto.MemberSummary;
import com.jecheol.member.service.FollowService;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 공개 프로필·팔로우 (docs/api-contract.md 2장). 조회 공개, 팔로우는 로그인 */
@RestController
@RequestMapping("/api/members")
public class MemberController {

    private final FollowService followService;

    public MemberController(FollowService followService) {
        this.followService = followService;
    }

    @GetMapping("/{id}")
    public MemberProfile profile(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        return followService.profile(id, me);
    }

    @PutMapping("/{id}/follow")
    public ResponseEntity<Void> follow(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        followService.follow(id, me);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}/follow")
    public ResponseEntity<Void> unfollow(@PathVariable Long id, @AuthenticationPrincipal LoginUser me) {
        followService.unfollow(id, me);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/followers")
    public PageResponse<MemberSummary> followers(
            @PathVariable Long id,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size) {
        return followService.followers(id, page, size);
    }

    @GetMapping("/{id}/following")
    public PageResponse<MemberSummary> following(
            @PathVariable Long id,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "1~10000") @Max(value = 10000, message = "1~10000") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "1~50") @Max(value = 50, message = "1~50") int size) {
        return followService.following(id, page, size);
    }
}
