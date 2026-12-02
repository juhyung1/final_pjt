package com.ssafy.jobslab.domain.checkin;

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

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username="checkin-tester")
class CheckinApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired org.mybatis.spring.SqlSessionTemplate sqlSession;
    long user, experience;
    @BeforeEach void setup() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('checkin-tester','x','test','test')");
        user = db.queryForObject("SELECT id FROM users WHERE login_id='checkin-tester'",Long.class);
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,'2026-11-02','SELF','test')",user);
        experience = db.queryForObject("SELECT id FROM experience WHERE user_id=?",Long.class,user);
    }
    org.springframework.mock.web.MockHttpServletRequest csrf(org.springframework.mock.web.MockHttpServletRequest request) {
        try { var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token); request.addHeader("X-XSRF-TOKEN",token.getValue()); return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    String body(long id, String extra) { return "{\"experienceId\":"+id+",\"reason\":\"OTHER\",\"doneDate\":\"2026-11-02\""+extra+"}"; }
    long create() throws Exception {
        var response=mvc.perform(post("/api/checkins").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
                .content(body(experience,",\"jobRoleId\":1,\"retryIntent\":4"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.doneDate").value("2026-11-02")).andReturn().getResponse();
        return json.readTree(response.getContentAsString()).get("id").asLong();
    }
    @Test void crud_선택값_검증_소유권() throws Exception {
        long id=create();
        mvc.perform(get("/api/checkins").param("experienceId",Long.toString(experience))).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/checkins").param("jobRoleId","1")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(patch("/api/checkins/{id}",id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body(experience,"")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.retryIntent").isEmpty());
        mvc.perform(post("/api/checkins").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body(experience,",\"immersion\":6"))).andExpect(status().isBadRequest());
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('other-checkin','x','x','x')");
        long other=db.queryForObject("SELECT id FROM users WHERE login_id='other-checkin'",Long.class);
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,'2026-11-02','SELF','private')",other);
        long privateExperience=db.queryForObject("SELECT id FROM experience WHERE user_id=?",Long.class,other);
        mvc.perform(post("/api/checkins").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body(privateExperience,""))).andExpect(status().isNotFound());
        mvc.perform(delete("/api/checkins/{id}",id).with(this::csrf)).andExpect(status().isNoContent());
        mvc.perform(get("/api/checkins/{id}",id)).andExpect(status().isNotFound());
    }
    @Test void 체크인_변경과_삭제는_분석에_반영된다() throws Exception {
        long id=create();
        var response=mvc.perform(post("/api/analyses").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse();
        long snapshot=json.readTree(response.getContentAsString()).get("id").asLong();
        mvc.perform(patch("/api/checkins/{id}",id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content(body(experience,",\"jobRoleId\":1,\"retryIntent\":2"))).andExpect(status().isOk());
        sqlSession.clearCache();
        mvc.perform(get("/api/analyses/{id}",snapshot)).andExpect(jsonPath("$.status").value("STALE"));
        mvc.perform(delete("/api/checkins/{id}",id).with(this::csrf)).andExpect(status().isNoContent());
        sqlSession.clearCache();
        mvc.perform(get("/api/analyses/{id}",snapshot)).andExpect(jsonPath("$.status").value("INVALIDATED"));
    }
}
