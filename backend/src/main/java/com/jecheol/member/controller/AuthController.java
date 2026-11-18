package com.jecheol.member.controller;

import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.LoginRequest;
import com.jecheol.member.dto.MeResponse;
import com.jecheol.member.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** docs/api-contract.md 1장 — /api/auth/** (csrf는 global.security.CsrfController) */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/login")
    public MeResponse login(@Valid @RequestBody LoginRequest req, HttpServletResponse res) {
        return authService.login(req.loginId(), req.password(), res);
    }

    @PostMapping("/refresh")
    public ResponseEntity<Void> refresh(HttpServletRequest req, HttpServletResponse res) {
        authService.refresh(req, res);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@AuthenticationPrincipal LoginUser me, HttpServletRequest req,
                                       HttpServletResponse res) {
        authService.logout(me, req, res);
        return ResponseEntity.noContent().build();
    }
}
