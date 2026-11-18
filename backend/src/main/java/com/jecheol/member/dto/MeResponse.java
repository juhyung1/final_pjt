package com.jecheol.member.dto;

/** docs/api-contract.md 1장 `Me` — 본인에게만 내려주는 정보. */
public record MeResponse(
        Long userId,
        String loginId,
        String name,
        String nickname,
        String role,
        boolean allergyConfigured
) {
    public static MeResponse from(MemberRow row) {
        return new MeResponse(row.getUserId(), row.getLoginId(), row.getName(), row.getNickname(), row.getRole(),
                row.isAllergyConfigured());
    }
}
