package com.jecheol.member.controller;

import com.jecheol.global.security.AuthCookies;
import com.jecheol.global.security.JwtProvider;
import com.jecheol.global.security.SecurityConfig;
import com.jecheol.member.dto.MeResponse;
import com.jecheol.member.dto.MemberRow;
import com.jecheol.member.mapper.MemberMapper;
import com.jecheol.member.service.MemberService;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** JWT 필터: 쿠키의 access 토큰과 DB의 상태·token_version 이 맞을 때만 로그인으로 본다. */
@WebMvcTest(UserController.class)
@Import({SecurityConfig.class, JwtProvider.class, AuthCookies.class})
class UserControllerSecurityTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JwtProvider jwtProvider;

    @MockitoBean
    MemberService memberService;

    @MockitoBean
    MemberMapper memberMapper;

    @Test
    void 쿠키가_없으면_401() throws Exception {
        mvc.perform(get("/api/users/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void 유효한_access_쿠키면_내_정보를_준다() throws Exception {
        given(memberMapper.findById(2L)).willReturn(user(2L, "ACTIVE", 5));
        given(memberService.me(2L)).willReturn(new MeResponse(2L, "member1", "회원일", "연근러버", "MEMBER", false));

        mvc.perform(get("/api/users/me").cookie(access(2L, 5)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.loginId").value("member1"));
    }

    @Test
    void 로그아웃으로_버전이_오른_뒤의_옛_토큰은_401() throws Exception {
        given(memberMapper.findById(2L)).willReturn(user(2L, "ACTIVE", 6)); // 로그아웃으로 5 → 6

        mvc.perform(get("/api/users/me").cookie(access(2L, 5)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void 탈퇴한_회원의_토큰은_401() throws Exception {
        given(memberMapper.findById(2L)).willReturn(user(2L, "WITHDRAWN", 5));

        mvc.perform(get("/api/users/me").cookie(access(2L, 5)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void refresh_토큰을_access_쿠키에_넣어도_401() throws Exception {
        given(memberMapper.findById(2L)).willReturn(user(2L, "ACTIVE", 5));

        mvc.perform(get("/api/users/me")
                        .cookie(new Cookie(AuthCookies.ACCESS_COOKIE, jwtProvider.createRefreshToken(2L, 5))))
                .andExpect(status().isUnauthorized());
    }

    private Cookie access(long userId, int version) {
        return new Cookie(AuthCookies.ACCESS_COOKIE, jwtProvider.createAccessToken(userId, "MEMBER", version));
    }

    private static MemberRow user(long id, String status, int version) {
        MemberRow row = new MemberRow();
        row.setUserId(id);
        row.setLoginId("member1");
        row.setRole("MEMBER");
        row.setStatus(status);
        row.setTokenVersion(version);
        return row;
    }
}
