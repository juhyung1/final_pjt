package com.ssafy.jobslab.domain.posting;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username="scrap-tester")
class ScrapApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    org.springframework.mock.web.MockHttpServletRequest realCsrf(org.springframework.mock.web.MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    @Test void 저장_스냅샷_중복_소유권_수정_삭제() throws Exception {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('scrap-tester','x','test','test'),('scrap-other','x','other','other')");
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at) VALUES ('TEST','원래 제목','회사',1,'ANY','2020-01-01')");
        long posting = db.queryForObject("SELECT id FROM job_posting WHERE title='원래 제목'", Long.class);
        String body = "{\"postingId\":" + posting + ",\"reason\":\"관심\",\"note\":\"메모\"}";
        var response = mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isCreated()).andReturn().getResponse();
        long id = json.readTree(response.getContentAsString()).get("id").asLong();
        mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
        db.update("UPDATE job_posting SET title='바뀐 제목' WHERE id=?", posting);
        mvc.perform(get("/api/scraps")).andExpect(status().isOk()).andExpect(jsonPath("$.content[0].title").value("원래 제목")).andExpect(jsonPath("$.content[0].expiresAt").value("2020-01-01"));
        mvc.perform(patch("/api/scraps/{id}", id).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"수정\",\"note\":null}")).andExpect(status().isOk()).andExpect(jsonPath("$.reason").value("수정"));
        mvc.perform(delete("/api/scraps/{id}", id).with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("scrap-other")).with(this::realCsrf)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/scraps/{id}", id).with(this::realCsrf)).andExpect(status().isNoContent());
        mvc.perform(get("/api/scraps")).andExpect(jsonPath("$.totalElements").value(0));
    }
}
