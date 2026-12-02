package com.ssafy.jobslab.global.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CsrfController {
	@GetMapping("/api/auth/csrf")
	public ResponseEntity<Void> csrf(CsrfToken token) {
		// 지연 생성된 토큰을 실제로 읽어 쿠키가 발급되도록 한다.
		token.getToken();
		return ResponseEntity.noContent().build();
	}
}
