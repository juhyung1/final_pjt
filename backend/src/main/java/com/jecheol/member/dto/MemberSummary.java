package com.jecheol.member.dto;

/** 공통 타입 MemberSummary (docs/api-contract.md 0장). 탈퇴 회원은 닉네임을 숨긴다. */
public record MemberSummary(Long userId, String nickname, boolean withdrawn) {

    public static final String WITHDRAWN_NICKNAME = "탈퇴 회원";

    public static MemberSummary of(Long userId, String nickname, String status) {
        boolean withdrawn = "WITHDRAWN".equals(status);
        return new MemberSummary(userId, withdrawn ? WITHDRAWN_NICKNAME : nickname, withdrawn);
    }
}
