package com.ssafy.jobslab.domain.posting;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.global.auth.CurrentUser;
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
    @Autowired CurrentUser currentUser;
    @Autowired AnalysisInputLock inputLock;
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
        var response = mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isCreated()).andExpect(jsonPath("$.expired").value(true)).andReturn().getResponse();
        long id = json.readTree(response.getContentAsString()).get("id").asLong();
        mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isConflict());
        db.update("UPDATE job_posting SET title='바뀐 제목' WHERE id=?", posting);
        mvc.perform(get("/api/scraps")).andExpect(status().isOk()).andExpect(jsonPath("$.content[0].title").value("원래 제목")).andExpect(jsonPath("$.content[0].expiresAt").value("2020-01-01")).andExpect(jsonPath("$.content[0].expired").value(true));
        mvc.perform(patch("/api/scraps/{id}", id).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"수정\",\"note\":null}")).andExpect(status().isOk()).andExpect(jsonPath("$.reason").value("수정")).andExpect(jsonPath("$.expired").value(true));
        mvc.perform(delete("/api/scraps/{id}", id).with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("scrap-other")).with(this::realCsrf)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/scraps/{id}", id).with(this::realCsrf)).andExpect(status().isNoContent());
        mvc.perform(get("/api/scraps")).andExpect(jsonPath("$.totalElements").value(0));
    }

    /**
     * 마감 여부는 서울 날짜 기준. 시계를 UTC 2026-12-02 15:30 (= 서울 2026-12-03 00:30) 으로 고정한다.
     * UTC 날짜로 계산했다면 12-02 마감 공고가 아직 유효(false)로 나왔을 시각이다.
     */
    @Test void 마감_여부는_서울_오늘_기준() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('scrap-tester','x','test','test')");
        long user = db.queryForObject("SELECT id FROM users WHERE login_id='scrap-tester'", Long.class);
        Object[][] rows = {{"어제 마감", "2026-12-02", "2026-11-30 10:00:00"}, {"오늘 마감", "2026-12-03", "2026-11-30 11:00:00"}, {"마감일 없음", null, "2026-11-30 12:00:00"}};
        for (Object[] r : rows) {
            db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at) VALUES ('TEST',?,'회사',1,'ANY',?)", r[0], r[1]);
            long posting = db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, r[0]);
            db.update("INSERT INTO scrap (user_id,posting_id,title_snapshot,company_snapshot,expires_at_snapshot,reason,saved_at) VALUES (?,?,?,'회사',?,'관심',?)", user, posting, r[0], r[1], r[2]);
        }
        var clock = Clock.fixed(Instant.parse("2026-12-02T15:30:00Z"), ZoneId.of("Asia/Seoul"));
        var controller = new ScrapController(db, currentUser, inputLock, clock);
        var auth = UsernamePasswordAuthenticationToken.authenticated("scrap-tester", null, List.of());
        var content = controller.list(auth, 0, 20).content();
        assertThat(content).extracting(ScrapController.Scrap::title, ScrapController.Scrap::expired).containsExactly(
                tuple("마감일 없음", false), tuple("오늘 마감", false), tuple("어제 마감", true));
    }
}
