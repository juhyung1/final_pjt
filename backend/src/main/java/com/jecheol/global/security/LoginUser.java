package com.jecheol.global.security;

/**
 * JWT 필터가 SecurityContext에 넣는 로그인 사용자.
 * 컨트롤러에서 {@code @AuthenticationPrincipal LoginUser me} 로 받는다.
 */
public record LoginUser(Long userId, String role) {

    public boolean isAdmin() {
        return "ADMIN".equals(role);
    }
}
