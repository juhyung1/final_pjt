package com.jecheol.member.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

/** 가입 검증 규칙: docs/api-contract.md 1장. allergenIds 생략·빈 배열이면 알레르기 설정을 건너뛴다. */
public record SignupRequest(
        @NotBlank(message = "아이디를 입력해 주세요.")
        @Pattern(regexp = "^[a-z0-9]{4,20}$", message = "아이디는 영문 소문자·숫자 4~20자입니다.")
        String loginId,

        @NotBlank(message = "비밀번호를 입력해 주세요.")
        @Size(min = 8, max = 64, message = "비밀번호는 8~64자입니다.")
        String password,

        @NotBlank(message = "이름을 입력해 주세요.")
        @Size(max = 30, message = "이름은 30자 이하입니다.")
        String name,

        @NotBlank(message = "닉네임을 입력해 주세요.")
        @Size(min = 2, max = 15, message = "닉네임은 2~15자입니다.")
        String nickname,

        List<Long> allergenIds
) {
}
