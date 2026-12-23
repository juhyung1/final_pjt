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
    @Autowired com.ssafy.jobslab.domain.schedule.service.ScheduleService scheduleService;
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

    /** 리뷰 3: 공고 마감일이 바뀌면 관심 목록·홈·스크랩 상세가 모두 지금 마감일을 보인다(저장할 때의 복사본이 아니다). */
    @Test void 저장한_뒤_공고_마감일이_바뀌면_모든_화면이_새_마감일을_보인다() throws Exception {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('scrap-tester','x','test','test')");
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at) VALUES ('TEST','마감 연장 공고','회사',1,'ANY','2020-01-01')");
        long posting = db.queryForObject("SELECT id FROM job_posting WHERE title='마감 연장 공고'", Long.class);
        mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + posting + "}")).andExpect(status().isCreated());
        db.update("UPDATE job_posting SET expires_at='2099-01-10' WHERE id=?", posting);
        for (String path : List.of("/api/scraps", "/api/saved-postings")) {
            mvc.perform(get(path)).andExpect(status().isOk()).andExpect(jsonPath("$.content.length()").value(1))
                    .andExpect(jsonPath("$.content[0].expiresAt").value("2099-01-10")).andExpect(jsonPath("$.content[0].expired").value(false));
        }
        mvc.perform(get("/api/home")).andExpect(status().isOk()).andExpect(jsonPath("$.savedPostings[0].expiresAt").value("2099-01-10"));
    }

    /** 12/21 QA: 관심 공고로 저장한 공고는 공고 목록(기본·추천순)과 상세에 scrapped=true. 다른 회원·비회원에게는 false. */
    @Test void 관심_공고로_저장한_공고는_목록과_상세에_표시된다() throws Exception {
        var other = org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("scrap-other");
        var guest = org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous();
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('scrap-tester','x','test','test'),('scrap-other','x','other','other')");
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST','스크랩 표시 공고','회사',1,'ANY'),('TEST','스크랩 안 한 공고','회사',1,'ANY')");
        long saved = db.queryForObject("SELECT id FROM job_posting WHERE title='스크랩 표시 공고'", Long.class);
        long notSaved = db.queryForObject("SELECT id FROM job_posting WHERE title='스크랩 안 한 공고'", Long.class);
        // 저장 전 조회는 넣지 않는다: 이 테스트는 한 트랜잭션이라 MyBatis 세션 캐시가 저장 전 결과를 돌려준다(저장은 JdbcTemplate).
        mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + saved + "}")).andExpect(status().isCreated()).andExpect(jsonPath("$.reason").value(""));
        long scrapId = db.queryForObject("SELECT id FROM scrap WHERE posting_id=?", Long.class, saved);

        mvc.perform(get("/api/postings/{id}", saved)).andExpect(status().isOk()).andExpect(jsonPath("$.scrapped").value(true));
        mvc.perform(get("/api/postings/{id}", notSaved)).andExpect(jsonPath("$.scrapped").value(false));
        for (String sort : List.of("deadline", "recommended")) {
            mvc.perform(get("/api/postings").param("keyword", "스크랩").param("sort", sort)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.content[?(@.id==" + saved + ")].scrapped").value(org.hamcrest.Matchers.contains(true)))
                    .andExpect(jsonPath("$.content[?(@.id==" + saved + ")].scrapId").value(org.hamcrest.Matchers.contains((int) scrapId)))
                    .andExpect(jsonPath("$.content[?(@.id==" + notSaved + ")].scrapped").value(org.hamcrest.Matchers.contains(false)));
        }
        mvc.perform(get("/api/postings/{id}", saved).with(other)).andExpect(jsonPath("$.scrapped").value(false));
        mvc.perform(get("/api/postings").param("keyword", "스크랩").with(other))
                .andExpect(jsonPath("$.content[?(@.id==" + saved + ")].scrapped").value(org.hamcrest.Matchers.contains(false)));
        mvc.perform(get("/api/postings/{id}", saved).with(guest)).andExpect(status().isOk()).andExpect(jsonPath("$.scrapped").value(false));
        mvc.perform(get("/api/postings").param("keyword", "스크랩").with(guest)).andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id==" + saved + ")].scrapped").value(org.hamcrest.Matchers.contains(false)));
    }

    /**
     * 12/21 QA 2차 4번: 상세가 scrapId 를 줘서 그 공고 상세에서 바로 취소(DELETE /api/scraps/{id})할 수 있다.
     * 취소하면 scrap 행만 지워진다(내 공고 관리의 지원 상태·메모, 내 일정은 그대로). 취소한 공고는 다시 저장된다.
     * 공고마다 처음 읽는 값만 본다: 이 테스트는 한 트랜잭션이라 MyBatis 세션 캐시가 같은 조회를 되풀이해 준다(저장·삭제는 JdbcTemplate).
     */
    @Test void 상세에_scrapId가_오고_취소해도_지원_상태와_일정은_남는다() throws Exception {
        var other = org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("scrap-other");
        var guest = org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous();
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('scrap-tester','x','test','test'),('scrap-other','x','other','other')");
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST','취소 확인 A','회사',1,'ANY'),('TEST','취소 확인 B','회사',1,'ANY')");
        long a = db.queryForObject("SELECT id FROM job_posting WHERE title='취소 확인 A'", Long.class);
        long b = db.queryForObject("SELECT id FROM job_posting WHERE title='취소 확인 B'", Long.class);
        long user = db.queryForObject("SELECT id FROM users WHERE login_id='scrap-tester'", Long.class);

        long scrapA = saveScrap(a);
        mvc.perform(get("/api/postings/{id}", a)).andExpect(jsonPath("$.scrapped").value(true)).andExpect(jsonPath("$.scrapId").value(scrapA));
        mvc.perform(get("/api/postings/{id}", a).with(other)).andExpect(jsonPath("$.scrapped").value(false)).andExpect(jsonPath("$.scrapId").doesNotExist());
        mvc.perform(get("/api/postings/{id}", a).with(guest)).andExpect(status().isOk()).andExpect(jsonPath("$.scrapId").doesNotExist());

        long scrapB = saveScrap(b);
        db.update("INSERT INTO application (user_id,posting_id,status,memo) VALUES (?,?,'APPLIED','지원했어요')", user, b);
        db.update("INSERT INTO user_schedule (user_id,posting_id,type,title,schedule_date) VALUES (?,?,'DEADLINE','서류 마감','2026-12-31')", user, b);
        mvc.perform(delete("/api/scraps/{id}", scrapB).with(this::realCsrf)).andExpect(status().isNoContent());
        mvc.perform(get("/api/postings/{id}", b)).andExpect(jsonPath("$.scrapped").value(false)).andExpect(jsonPath("$.scrapId").doesNotExist());
        mvc.perform(get("/api/scraps")).andExpect(jsonPath("$.totalElements").value(1));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM application WHERE user_id=? AND posting_id=? AND status='APPLIED' AND memo='지원했어요'", Long.class, user, b)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND posting_id=?", Long.class, user, b)).isEqualTo(1);

        // 취소한 공고를 다시 저장할 수 있다.
        mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + b + ",\"reason\":\"다시\"}")).andExpect(status().isCreated());
        mvc.perform(get("/api/scraps")).andExpect(jsonPath("$.totalElements").value(2));
    }

    private long saveScrap(long posting) throws Exception {
        var response = mvc.perform(post("/api/scraps").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"postingId\":" + posting + ",\"reason\":\"관심\"}")).andExpect(status().isCreated()).andReturn().getResponse();
        return json.readTree(response.getContentAsString()).get("id").asLong();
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
        var controller = new ScrapController(db, currentUser, inputLock, scheduleService, clock);
        var auth = UsernamePasswordAuthenticationToken.authenticated("scrap-tester", null, List.of());
        var content = controller.list(auth, 0, 20).content();
        assertThat(content).extracting(ScrapController.Scrap::title, ScrapController.Scrap::expired).containsExactly(
                tuple("마감일 없음", false), tuple("오늘 마감", false), tuple("어제 마감", true));
    }
}
