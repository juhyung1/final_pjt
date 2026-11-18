package com.jecheol.member.dto;

import jakarta.validation.constraints.Size;

/** 바꿀 값만 보낸다. newPassword가 있으면 currentPassword도 필요하고, 바꾸면 다시 로그인해야 한다. */
public record UpdateMeRequest(
        @Size(min = 2, max = 15, message = "닉네임은 2~15자입니다.") String nickname,
        String currentPassword,
        @Size(min = 8, max = 64, message = "비밀번호는 8~64자입니다.") String newPassword
) {
}
