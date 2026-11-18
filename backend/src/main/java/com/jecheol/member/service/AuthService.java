package com.jecheol.member.service;

import com.jecheol.global.error.BusinessException;
import com.jecheol.global.error.ErrorCode;
import com.jecheol.global.security.AuthCookies;
import com.jecheol.global.security.JwtProvider;
import com.jecheol.global.security.LoginUser;
import com.jecheol.member.dto.MeResponse;
import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.mapper.MemberMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 로그인·토큰 재발급·로그아웃. 토큰은 쿠키로만 주고받는다. */
@Service
public class AuthService {

    private final MemberMapper memberMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtProvider jwtProvider;
    private final AuthCookies authCookies;

    public AuthService(MemberMapper memberMapper, PasswordEncoder passwordEncoder, JwtProvider jwtProvider,
                       AuthCookies authCookies) {
        this.memberMapper = memberMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtProvider = jwtProvider;
        this.authCookies = authCookies;
    }

    /** 아이디가 없거나, 탈퇴했거나, 비밀번호가 틀리면 모두 같은 LOGIN_FAILED (어느 쪽이 틀렸는지 알려주지 않음). */
    @Transactional(readOnly = true)
    public MeResponse login(String loginId, String password, HttpServletResponse res) {
        MemberRow user = memberMapper.findByLoginId(loginId);
        if (user == null || !user.isActive() || !passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.LOGIN_FAILED);
        }
        authCookies.issue(res, user.getUserId(), user.getRole(), user.getTokenVersion());
        return MeResponse.from(user);
    }

    /** refresh_token 쿠키가 유효하면 두 토큰을 새로 발급(회전). 아니면 쿠키를 지우고 401. */
    @Transactional(readOnly = true)
    public void refresh(HttpServletRequest req, HttpServletResponse res) {
        MemberRow user = AuthCookies.read(req, AuthCookies.REFRESH_COOKIE)
                .flatMap(token -> jwtProvider.parse(token, JwtProvider.REFRESH))
                .map(claims -> {
                    MemberRow row = memberMapper.findById(claims.userId());
                    boolean valid = row != null && row.isActive() && row.getTokenVersion() == claims.tokenVersion();
                    return valid ? row : null;
                })
                .orElse(null);
        if (user == null) {
            authCookies.clear(res);
            throw new BusinessException(ErrorCode.UNAUTHENTICATED);
        }
        authCookies.issue(res, user.getUserId(), user.getRole(), user.getTokenVersion());
    }

    /**
     * token_version + 1 → 이 사용자가 가진 모든 토큰 무효. 쿠키도 지운다.
     * access가 만료돼 로그인 상태가 아니어도 refresh 쿠키가 유효하면 그 사용자를 무효화한다. 항상 성공(204).
     */
    @Transactional
    public void logout(LoginUser loginUser, HttpServletRequest req, HttpServletResponse res) {
        Long userId = loginUser != null ? loginUser.userId()
                : AuthCookies.read(req, AuthCookies.REFRESH_COOKIE)
                        .flatMap(token -> jwtProvider.parse(token, JwtProvider.REFRESH))
                        .filter(claims -> {
                            MemberRow row = memberMapper.findById(claims.userId());
                            return row != null && row.getTokenVersion() == claims.tokenVersion();
                        })
                        .map(JwtProvider.TokenClaims::userId)
                        .orElse(null);
        if (userId != null) {
            memberMapper.increaseTokenVersion(userId);
        }
        authCookies.clear(res);
    }
}
