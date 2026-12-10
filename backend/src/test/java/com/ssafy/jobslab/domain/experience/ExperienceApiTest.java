package com.ssafy.jobslab.domain.experience;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import org.junit.jupiter.api.BeforeEach;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "experience-tester")
class ExperienceApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired org.mybatis.spring.SqlSessionTemplate sqlSession;
    long user;
    static final String BODY = """
        {"doneDate":"2026-11-02","type":"PROJECT","task":"API","outputLink":"https://example.com","competencies":[{"competencyId":1,"level":2}]}
        """;
    @BeforeEach void setup() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('experience-tester','x','test','test')");
        user = db.queryForObject("SELECT id FROM users WHERE login_id='experience-tester'", Long.class);
    }
    org.springframework.mock.web.MockHttpServletRequest csrf(org.springframework.mock.web.MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token); request.addHeader("X-XSRF-TOKEN", token.getValue()); return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    long create() throws Exception {
        var response = mvc.perform(post("/api/experiences").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated()).andExpect(header().exists("Location")).andReturn().getResponse();
        return json.readTree(response.getContentAsString()).get("id").asLong();
    }
    @Test void 제목을_저장하고_목록과_상세에서_조회하며_기존_요청과_호환한다() throws Exception {
        String titled = BODY.replace("\"task\":\"API\"", "\"task\":\"API\",\"title\":\"  계약 구현  \"");
        var response = mvc.perform(post("/api/experiences").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(titled))
                .andExpect(status().isCreated()).andReturn().getResponse();
        long id = json.readTree(response.getContentAsString()).get("id").asLong();
        mvc.perform(get("/api/experiences/{id}", id)).andExpect(jsonPath("$.title").value("계약 구현"));
        mvc.perform(get("/api/experiences")).andExpect(jsonPath("$.content[0].title").value("계약 구현"));
        mvc.perform(patch("/api/experiences/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("계약 구현"));
        mvc.perform(patch("/api/experiences/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
                .content(BODY.replace("\"task\":\"API\"", "\"task\":\"API\",\"title\":\"\"")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").doesNotExist());
        long oldId = create();
        mvc.perform(get("/api/experiences/{id}", oldId)).andExpect(jsonPath("$.title").doesNotExist());
        String tooLong = BODY.replace("\"task\":\"API\"", "\"task\":\"API\",\"title\":\"" + "가".repeat(101) + "\"");
        mvc.perform(post("/api/experiences").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(tooLong))
                .andExpect(status().isBadRequest());
    }
    @Test void crud_필터_소유권과_분석_근거() throws Exception {
        long id = create();
        db.update("INSERT INTO checkin (user_id,experience_id,reason,done_date) VALUES (?,?,'OTHER','2026-11-02')", user,id);
        mvc.perform(get("/api/experiences").param("competencyId","1").param("from","2026-11-01"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].competencies[0].level").value(2));
        mvc.perform(get("/api/experiences/{id}",id)).andExpect(status().isOk()).andExpect(jsonPath("$.checkins[0].reason").value("OTHER"));
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('other-experience','x','other','other')");
        long other = db.queryForObject("SELECT id FROM users WHERE login_id='other-experience'",Long.class);
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,'2026-11-02','SELF','private')",other);
        long otherId = db.queryForObject("SELECT id FROM experience WHERE user_id=?",Long.class,other);
        mvc.perform(get("/api/experiences/{id}",otherId)).andExpect(status().isNotFound());
        var analysis = mvc.perform(post("/api/analyses").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse();
        long analysisId = json.readTree(analysis.getContentAsString()).get("id").asLong();
        mvc.perform(patch("/api/experiences/{id}",id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY))
            .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        sqlSession.clearCache();
        mvc.perform(get("/api/analyses/{id}",analysisId)).andExpect(jsonPath("$.status").value("STALE"));
        mvc.perform(delete("/api/experiences/{id}",id).with(this::csrf)).andExpect(status().isNoContent());
        sqlSession.clearCache();
        mvc.perform(get("/api/analyses/{id}",analysisId)).andExpect(jsonPath("$.status").value("INVALIDATED"));
        mvc.perform(get("/api/experiences/{id}",id)).andExpect(status().isNotFound());
    }
    @Test void 유효하지_않은_태그는_저장하지_않는다() throws Exception {
        for (String tags : new String[]{"[]", "[{\"competencyId\":1,\"level\":3}]", "[{\"competencyId\":999999,\"level\":1}]", "[{\"competencyId\":1,\"level\":1},{\"competencyId\":1,\"level\":2}]"}) {
            String body = "{\"doneDate\":\"2026-11-02\",\"type\":\"PROJECT\",\"task\":\"API\",\"competencies\":" + tags + "}";
            mvc.perform(post("/api/experiences").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        }
    }
}
