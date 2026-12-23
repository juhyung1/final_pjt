package com.ssafy.jobslab.domain.auth.google;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

/** 구글 로그인(12/21): 시작 → 콜백 → 가입 또는 로그인, 비밀번호 없는 회원의 재인증 탈퇴. 가짜 구글(FakeGoogleServer)로 돈다. */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class GoogleLoginApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    final FakeGoogleServer google = FakeGoogleServer.shared();
    MockHttpSession session;

    @DynamicPropertySource
    static void googleProperties(DynamicPropertyRegistry registry) {
        FakeGoogleServer.register(registry);
    }

    @BeforeEach void setup() {
        google.reset();
        session = new MockHttpSession();
    }

    MockHttpServletRequestBuilder csrf(MockHttpServletRequestBuilder b) throws Exception {
        Cookie token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
        return b.cookie(token).header("X-XSRF-TOKEN", token.getValue());
    }

    static Map<String, String> query(String location) {
        Map<String, String> out = new LinkedHashMap<>();
        String q = URI.create(location).getRawQuery();
        for (String pair : q == null ? new String[0] : q.split("&")) {
            int at = pair.indexOf('=');
            out.put(pair.substring(0, at), URLDecoder.decode(pair.substring(at + 1), StandardCharsets.UTF_8));
        }
        return out;
    }

    /** 시작해서 받은 state 로 콜백까지 간다. 돌아온 이동 주소를 준다. */
    String signInThroughGoogle(String startQuery) throws Exception {
        String authorize = mvc.perform(get("/api/auth/google/start" + startQuery).session(session))
                .andExpect(status().isFound()).andReturn().getResponse().getRedirectedUrl();
        Map<String, String> q = query(authorize);
        google.expectedChallenge = q.get("code_challenge");
        return mvc.perform(get("/api/auth/google/callback").param("code", FakeGoogleServer.CODE).param("state", q.get("state")).session(session))
                .andExpect(status().isFound()).andReturn().getResponse().getRedirectedUrl();
    }

    MvcResult signup(String body) throws Exception {
        return mvc.perform(csrf(post("/api/auth/google/signup")).session(session).contentType(MediaType.APPLICATION_JSON).content(body)).andReturn();
    }

    String me() throws Exception {
        return mvc.perform(get("/api/auth/me").session(session)).andReturn().getResponse().getContentAsString();
    }

    @Test void 시작하면_state와_PKCE_S256을_붙여_구글_승인_화면으로_보낸다() throws Exception {
        String location = mvc.perform(get("/api/auth/google/start").session(session)).andExpect(status().isFound())
                .andReturn().getResponse().getRedirectedUrl();
        assertThat(location).startsWith(google.baseUrl() + "/auth?");
        Map<String, String> q = query(location);
        assertThat(q.get("state")).hasSizeGreaterThanOrEqualTo(43); // 32바이트 base64url
        assertThat(q.get("code_challenge_method")).isEqualTo("S256");
        assertThat(q.get("scope")).isEqualTo("openid email profile");
        assertThat(q.get("redirect_uri")).isEqualTo(FakeGoogleServer.REDIRECT_URI);
        assertThat(location).doesNotContain("must_never_leak");
    }

    @Test void 처음_들어온_구글_계정은_약관과_닉네임을_받아_가입하고_바로_로그인한다() throws Exception {
        assertThat(signInThroughGoogle("?redirect=/community")).isEqualTo("/signup/google");
        mvc.perform(get("/api/auth/google/pending").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("fake-user@example.com")).andExpect(jsonPath("$.name").doesNotExist());

        MvcResult noTerms = signup("{\"name\":\"구글\",\"nickname\":\"구글닉\"}");
        assertThat(noTerms.getResponse().getStatus()).isEqualTo(400);
        assertThat(noTerms.getResponse().getContentAsString()).contains("TERMS_NOT_AGREED");

        MvcResult ok = signup("{\"nickname\":\"구글닉\",\"agreeTerms\":true,\"agreePrivacy\":true}");
        assertThat(ok.getResponse().getStatus()).isEqualTo(201);
        assertThat(ok.getResponse().getContentAsString()).contains("\"redirect\":\"/community\"");
        var row = db.queryForMap("SELECT u.login_id, u.password_hash, u.name, u.terms_agreed_at, u.privacy_agreed_at FROM users u "
                + "JOIN oauth_account o ON o.user_id = u.id WHERE o.provider = 'GOOGLE' AND o.provider_user_id = ?", google.sub);
        assertThat((String) row.get("login_id")).startsWith("google_").doesNotContain(google.sub);
        assertThat(row.get("password_hash")).isEqualTo("");
        assertThat(row.get("name")).isEqualTo(""); // 구글이 준 이름도 저장하지 않는다
        assertThat(row.get("terms_agreed_at")).isNotNull();
        assertThat(row.get("privacy_agreed_at")).isNotNull();
        assertThat(me()).contains("구글닉");
        // 가입 대기는 쓰고 나면 사라진다
        mvc.perform(get("/api/auth/google/pending").session(session)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NO_GOOGLE_SIGNUP"));
    }

    @Test void 연결된_구글_계정은_바로_로그인하고_돌아갈_화면으로_간다_밖의_주소는_홈으로_바꾼다() throws Exception {
        signInThroughGoogle("");
        signup("{\"name\":\"구글\",\"nickname\":\"다시온\",\"agreeTerms\":true,\"agreePrivacy\":true}");

        session = new MockHttpSession();
        assertThat(signInThroughGoogle("?redirect=/experiences")).isEqualTo("/experiences");
        assertThat(me()).contains("다시온");
        session = new MockHttpSession();
        assertThat(signInThroughGoogle("?redirect=//evil.example.com")).isEqualTo("/");
    }

    @Test void state가_틀리면_구글을_부르지_않고_거절한다() throws Exception {
        mvc.perform(get("/api/auth/google/start").session(session));
        String location = mvc.perform(get("/api/auth/google/callback").param("code", FakeGoogleServer.CODE).param("state", "forged").session(session))
                .andReturn().getResponse().getRedirectedUrl();
        assertThat(location).isEqualTo("/login?oauth=error&reason=STATE_MISMATCH");
        assertThat(google.tokenCalls.get()).isZero();
        // 다른 세션(공격자가 만든 콜백 주소)도 같다
        String other = mvc.perform(get("/api/auth/google/callback").param("code", "x").param("state", "y").session(new MockHttpSession()))
                .andReturn().getResponse().getRedirectedUrl();
        assertThat(other).isEqualTo("/login?oauth=error&reason=STATE_MISMATCH");
    }

    @Test void 구글에서_거절하면_로그인_화면으로_돌아간다() throws Exception {
        String authorize = mvc.perform(get("/api/auth/google/start").session(session)).andReturn().getResponse().getRedirectedUrl();
        String location = mvc.perform(get("/api/auth/google/callback").param("error", "access_denied").param("state", query(authorize).get("state")).session(session))
                .andReturn().getResponse().getRedirectedUrl();
        assertThat(location).isEqualTo("/login?oauth=denied");
    }

    @Test void 구글_가입_회원은_비밀번호로_로그인할_수_없다() throws Exception {
        signInThroughGoogle("");
        signup("{\"name\":\"구글\",\"nickname\":\"비번없음\",\"agreeTerms\":true,\"agreePrivacy\":true}");
        String loginId = db.queryForObject("SELECT login_id FROM users WHERE nickname = '비번없음'", String.class);
        mvc.perform(csrf(post("/api/auth/login")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"loginId\":\"" + loginId + "\",\"password\":\"anything1\"}")).andExpect(status().isUnauthorized());
    }

    @Test void 구글_가입_회원의_탈퇴는_같은_구글_계정으로_다시_인증한_뒤에만_된다() throws Exception {
        signInThroughGoogle("");
        signup("{\"name\":\"구글\",\"nickname\":\"떠날사람\",\"agreeTerms\":true,\"agreePrivacy\":true}");
        mvc.perform(get("/api/users/me").session(session)).andExpect(jsonPath("$.loginType").value("GOOGLE"))
                // 구글 회원의 주소는 연결 행에서 읽는다. 공개 프로필에는 없다
                .andExpect(jsonPath("$.email").value("fake-user@example.com"));

        mvc.perform(csrf(delete("/api/users/me")).session(session).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("REAUTH_REQUIRED"));

        // 다른 구글 계정으로 재인증하면 거절
        google.sub = "different-google-account";
        assertThat(signInThroughGoogle("?mode=reauth")).isEqualTo("/settings?reauth=error&reason=ACCOUNT_MISMATCH");
        mvc.perform(csrf(delete("/api/users/me")).session(session).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());

        google.sub = "109876543210987654321";
        assertThat(signInThroughGoogle("?mode=reauth")).isEqualTo("/settings?reauth=google");
        mvc.perform(csrf(delete("/api/users/me")).session(session).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM oauth_account WHERE provider='GOOGLE' AND provider_user_id=?", Integer.class, google.sub)).isZero();
    }

    @Test void 비회원은_재인증을_시작할_수_없다() throws Exception {
        String location = mvc.perform(get("/api/auth/google/start").param("mode", "reauth").session(session))
                .andReturn().getResponse().getRedirectedUrl();
        assertThat(location).isEqualTo("/settings?reauth=error&reason=NOT_LINKED");
    }

    @Test void 한_회원이_GitHub_연결과_구글_로그인을_함께_가질_수_있다() throws Exception {
        signInThroughGoogle("");
        signup("{\"name\":\"구글\",\"nickname\":\"둘다\",\"agreeTerms\":true,\"agreePrivacy\":true}");
        long userId = db.queryForObject("SELECT id FROM users WHERE nickname = '둘다'", Long.class);
        db.update("INSERT INTO oauth_account (user_id, provider, provider_user_id, provider_login) VALUES (?, 'GITHUB', '4242', 'octo')", userId);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM oauth_account WHERE user_id = ?", Integer.class, userId)).isEqualTo(2);
    }
}
