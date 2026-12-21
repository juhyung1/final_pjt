package com.ssafy.jobslab.domain.share;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;

/** 암호화 키(SHARE_TOKEN_KEY)가 없을 때: 서버는 뜨고, 링크는 예전처럼 만들어지고 열리지만 token_enc 는 비고 복사는 안 된다. */
@SpringBootTest(properties = "app.share.token-key=") @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class ShareNoKeyApiTest {

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired PasswordEncoder encoder;

    long analysisId;

    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    @BeforeEach void data() throws Exception {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", "nokey-a", encoder.encode("password123"), "가짜이름", "키없음닉");
        long a = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, "nokey-a");
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,?,'PROJECT',?)", a, java.sql.Date.valueOf("2026-11-02"), "회원 API 만들기");
        long experience = db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
        db.update("INSERT INTO experience_competency (experience_id,competency_id,level) VALUES (?,1,2)", experience);
        String text = mvc.perform(post("/api/analyses").with(user("nokey-a")).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON)
                .content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        analysisId = JsonPath.<Integer>read(text, "$.id");
    }

    @Test void 키가_없으면_링크는_예전처럼_만들어지고_열리지만_token_enc_는_비어_복사할_수_없다() throws Exception {
        String text = mvc.perform(post("/api/shares").with(user("nokey-a")).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON)
                .content("{\"analysisId\":" + analysisId + ",\"jobRoleId\":1}")).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = JsonPath.<Integer>read(text, "$.id");
        String token = JsonPath.read(text, "$.token");
        assertThat(db.queryForObject("SELECT token_enc FROM share_link WHERE id=?", String.class, id)).isNull();
        mvc.perform(get("/api/shared/{t}", token)).andExpect(status().isOk());
        mvc.perform(get("/api/shares").with(user("nokey-a"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].copyable").value(false)).andExpect(jsonPath("$.content[0].maskedLink").doesNotExist());
        mvc.perform(get("/api/shares/{id}/url", id).with(user("nokey-a"))).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_NOT_COPYABLE"));
        mvc.perform(post("/api/shares/{id}/extend", id).with(user("nokey-a")).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"days\":7}"))
                .andExpect(status().isOk());
    }

}
