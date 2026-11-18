package com.jecheol.member.controller;

import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.MeResponse;
import com.jecheol.member.dto.MyAllergensRequest;
import com.jecheol.member.dto.MyAllergensResponse;
import com.jecheol.member.dto.SignupRequest;
import com.jecheol.member.dto.UpdateMeRequest;
import com.jecheol.member.dto.WithdrawRequest;
import com.jecheol.member.service.MemberService;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** docs/api-contract.md 1장 — 가입, 내 정보, 탈퇴, 내 알레르기. /users/me/** 는 로그인 필요(SecurityConfig). */
@RestController
@RequestMapping("/api/users")
public class UserController {

    private final MemberService memberService;

    public UserController(MemberService memberService) {
        this.memberService = memberService;
    }

    @PostMapping
    public ResponseEntity<MeResponse> signup(@Valid @RequestBody SignupRequest req, HttpServletResponse res) {
        return ResponseEntity.status(HttpStatus.CREATED).body(memberService.signup(req, res));
    }

    @GetMapping("/me")
    public MeResponse me(@AuthenticationPrincipal LoginUser me) {
        return memberService.me(me.userId());
    }

    @PatchMapping("/me")
    public MeResponse updateMe(@AuthenticationPrincipal LoginUser me, @Valid @RequestBody UpdateMeRequest req,
                               HttpServletResponse res) {
        return memberService.updateMe(me.userId(), req, res);
    }

    @DeleteMapping("/me")
    public ResponseEntity<Void> withdraw(@AuthenticationPrincipal LoginUser me, @Valid @RequestBody WithdrawRequest req,
                                         HttpServletResponse res) {
        memberService.withdraw(me.userId(), req.password(), res);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me/allergens")
    public MyAllergensResponse myAllergens(@AuthenticationPrincipal LoginUser me) {
        return memberService.myAllergens(me.userId());
    }

    @PutMapping("/me/allergens")
    public MyAllergensResponse replaceMyAllergens(@AuthenticationPrincipal LoginUser me,
                                                  @Valid @RequestBody MyAllergensRequest req) {
        return memberService.replaceMyAllergens(me.userId(), req.allergenIds());
    }
}
