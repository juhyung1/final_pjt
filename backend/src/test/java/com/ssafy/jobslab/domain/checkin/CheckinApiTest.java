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
    /** QA D-6: 1분 체크아웃의 doneDate 는 경험 날짜라 옛 날짜가 된다. 체크아웃을 남긴 한국 날짜는 createdDate 로 따로 준다. */
    @Test void 작성일_createdDate는_경험_날짜와_따로_한국_날짜로_나온다() throws Exception {
        long id=create();
        String today=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
        mvc.perform(get("/api/checkins/{id}",id)).andExpect(jsonPath("$.doneDate").value("2026-11-02")).andExpect(jsonPath("$.createdDate").value(today));
        // 한국 새벽 00:30 은 UTC 로는 전날이다. DB 시각 그대로 한국 날짜로 읽는다.
        db.update("UPDATE checkin SET created_at='2026-12-12 00:30:00' WHERE id=?",id);
        mvc.perform(get("/api/checkins/{id}",id)).andExpect(jsonPath("$.createdDate").value("2026-12-12"));
        db.update("UPDATE checkin SET created_at='2026-12-11 23:59:59' WHERE id=?",id);
        mvc.perform(get("/api/checkins/{id}",id)).andExpect(jsonPath("$.createdDate").value("2026-12-11"));
        // 고쳐도 작성일은 그대로다.
        mvc.perform(patch("/api/checkins/{id}",id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body(experience,"")))
            .andExpect(jsonPath("$.createdDate").value("2026-12-11"));
    }
    @Test void sort_createdAt은_남긴_순서로_정렬하고_기본은_체크아웃_날짜순이다() throws Exception {
        long old=create();
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,'2026-12-01','SELF','newer')",user);
        long newerExperience=db.queryForObject("SELECT MAX(id) FROM experience",Long.class);
        long newer=json.readTree(mvc.perform(post("/api/checkins").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content("{\"experienceId\":"+newerExperience+",\"reason\":\"OTHER\",\"doneDate\":\"2026-12-01\"}")).andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString()).get("id").asLong();
        // old(체크아웃 날짜 11/02)를 나중에 남긴 것처럼 만든다.
        db.update("UPDATE checkin SET created_at='2026-12-10 10:00:00' WHERE id=?",newer);
        db.update("UPDATE checkin SET created_at='2026-12-12 10:00:00' WHERE id=?",old);
        mvc.perform(get("/api/checkins")).andExpect(jsonPath("$.content[0].id").value(newer));
        mvc.perform(get("/api/checkins").param("sort","doneDate")).andExpect(jsonPath("$.content[0].id").value(newer));
        mvc.perform(get("/api/checkins").param("sort","createdAt")).andExpect(jsonPath("$.content[0].id").value(old));
        mvc.perform(get("/api/checkins").param("sort","id")).andExpect(status().isBadRequest());
    }
    @Test void 체크아웃_변경과_삭제는_분석에_반영된다() throws Exception {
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
