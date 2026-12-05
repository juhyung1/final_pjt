package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/**
 * JL16b OAuth 키가 없는 서버. 키 셋을 비워 둔 설정이다(개발자 PC 의 .env 에 진짜 키가 있어도 이 테스트 설정이 앞선다).
 * 서버는 그대로 뜨고(이 컨텍스트가 떴다는 것이 증거), 연결 시작만 503 GITHUB_NOT_CONFIGURED 이다.
 * 상태 조회는 오류가 아니라 configured=false 로 알리고, 이미 있는 연결은 보이고 해제할 수 있다.
 * 키 하나만 비어도 같다(GithubOAuthPropertiesTest 가 조합별로 본다).
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@TestPropertySource(properties = { "app.github.client-id=", "app.github.client-secret=", "app.github.redirect-uri=" })
class GithubConnectionNotConfiguredTest {

    static final String LOGIN = "gh-nokey-user";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;

    long userId;

    @BeforeEach void setUp() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", LOGIN, encoder.encode("password123"), "이름", "닉");
        userId = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, LOGIN);
    }

    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    @Test void 키가_없으면_상태는_configured_false로_알리고_오류가_아니다() throws Exception {
        mvc.perform(get("/api/github/connection").with(user(LOGIN))).andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(false)).andExpect(jsonPath("$.connected").value(false));
    }

    @Test void 키가_없으면_시작은_503_GITHUB_NOT_CONFIGURED이고_상태_값을_만들지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        MockHttpServletRequestBuilder start = post("/api/github/connection/start").session(session).with(user(LOGIN)).with(this::realCsrf);
        mvc.perform(start).andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("GITHUB_NOT_CONFIGURED"));
        assertThat(session.getAttribute(com.ssafy.jobslab.domain.github.service.GithubOAuthService.SESSION_KEY)).isNull();
    }

    @Test void 키가_없으면_콜백은_상태_값이_없어_STATE_MISMATCH() throws Exception {
        mvc.perform(get("/api/github/callback").param("code", "x").param("state", "y").with(user(LOGIN))).andExpect(status().isFound())
                .andExpect(header().string("Location", "/github?result=error&reason=STATE_MISMATCH"));
    }

    @Test void 키가_없어도_이미_있는_연결은_보이고_해제할_수_있다() throws Exception {
        db.update("INSERT INTO oauth_account (user_id,provider,provider_user_id,provider_login,connected_at) VALUES (?,'GITHUB','4242','kept-login',?)", userId, Timestamp.valueOf("2026-12-01 09:00:00"));
        mvc.perform(get("/api/github/connection").with(user(LOGIN))).andExpect(status().isOk())
                .andExpect(jsonPath("$.configured").value(false)).andExpect(jsonPath("$.connected").value(true)).andExpect(jsonPath("$.login").value("kept-login"));
        mvc.perform(delete("/api/github/connection").with(user(LOGIN)).with(this::realCsrf)).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", Integer.class, userId)).isZero();
    }

}
