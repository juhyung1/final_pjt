package com.jecheol.global.security;

import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** 앱 시작 시 1회 호출 → XSRF-TOKEN 쿠키 발급. */
@RestController
public class CsrfController {

    @GetMapping("/api/auth/csrf")
    public ResponseEntity<Void> csrf(CsrfToken token) {
        token.getToken(); // 지연 로딩된 토큰을 읽어야 쿠키가 응답에 실린다
        return ResponseEntity.noContent().build();
    }
}
