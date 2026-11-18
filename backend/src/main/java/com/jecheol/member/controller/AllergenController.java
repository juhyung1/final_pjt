package com.jecheol.member.controller;

import com.jecheol.member.dto.AllergenRow;
import com.jecheol.member.service.MemberService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 지원 알레르기 목록 (공개). 식약처 표시 대상 19항목. */
@RestController
public class AllergenController {

    private final MemberService memberService;

    public AllergenController(MemberService memberService) {
        this.memberService = memberService;
    }

    @GetMapping("/api/allergens")
    public List<AllergenRow> allergens() {
        return memberService.allergens();
    }
}
