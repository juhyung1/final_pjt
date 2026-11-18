package com.jecheol.global.security;

import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.mapper.MemberMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * access_token 쿠키 → 서명·만료 확인 → users 한 건 조회(ACTIVE, token_version 일치) → SecurityContext.
 * 토큰이 없거나 틀려도 여기서 막지 않는다. 보호 API면 SecurityConfig의 진입점이 401을 돌려준다.
 * (스프링 빈으로 등록하지 않는다: 서블릿 필터로 두 번 등록되는 것을 막기 위해 SecurityConfig에서 직접 생성)
 */
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    private final JwtProvider jwtProvider;
    private final MemberMapper memberMapper;

    public JwtAuthenticationFilter(JwtProvider jwtProvider, MemberMapper memberMapper) {
        this.jwtProvider = jwtProvider;
        this.memberMapper = memberMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        AuthCookies.read(req, AuthCookies.ACCESS_COOKIE)
                .flatMap(token -> jwtProvider.parse(token, JwtProvider.ACCESS))
                .ifPresent(claims -> {
                    MemberRow user = memberMapper.findById(claims.userId());
                    if (user != null && user.isActive() && user.getTokenVersion() == claims.tokenVersion()) {
                        var principal = new LoginUser(user.getUserId(), user.getRole());
                        var auth = new UsernamePasswordAuthenticationToken(principal, null,
                                List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole())));
                        SecurityContextHolder.getContext().setAuthentication(auth);
                    }
                });
        chain.doFilter(req, res);
    }
}
