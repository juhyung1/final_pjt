package com.jecheol.season.controller;

import com.jecheol.global.security.JwtProvider;
import com.jecheol.global.security.SecurityConfig;
import com.jecheol.member.mapper.MemberMapper;
import com.jecheol.season.dto.SeasonResponse;
import com.jecheol.season.service.SeasonService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.BDDMockito.given;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 공개 접근, 월 범위 검증, 공통 오류 형식 확인. */
@WebMvcTest(SeasonController.class)
@Import({SecurityConfig.class, JwtProvider.class})
class SeasonControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    SeasonService seasonService;

    @MockitoBean
    MemberMapper memberMapper; // JWT 필터가 사용자 조회에 쓴다


    @Test
    void 비로그인도_조회할_수_있다() throws Exception {
        given(seasonService.findByMonth(12)).willReturn(new SeasonResponse(12, List.of()));

        mvc.perform(get("/api/seasons").param("month", "12"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.month").value(12))
                .andExpect(jsonPath("$.ingredients").isEmpty());
    }

    @Test
    void 범위_밖_월은_400_INVALID_INPUT() throws Exception {
        mvc.perform(get("/api/seasons").param("month", "13"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"))
                .andExpect(jsonPath("$.fieldErrors[0].field").value("month"))
                .andExpect(jsonPath("$.path").value("/api/seasons"));
    }

    @Test
    void 월_누락도_400() throws Exception {
        mvc.perform(get("/api/seasons"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_INPUT"));
    }

    @Test
    void 로그인이_필요한_API는_401_공통_형식() throws Exception {
        mvc.perform(get("/api/me/recipes"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }
}
