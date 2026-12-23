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
    org.springframework.test.web.servlet.ResultActions send(org.springframework.http.HttpMethod method, String path, String body) throws Exception {
        return mvc.perform(request(method, path).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body));
    }
    @Test void 기간을_저장하고_종료일_없음과_진행_중을_구분하며_잘못된_기간은_400() throws Exception {
        String period = BODY.replace("\"type\"", "\"endDate\":\"2026-11-20\",\"type\"");
        long id = json.readTree(send(org.springframework.http.HttpMethod.POST, "/api/experiences", period)
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("id").asLong();
        mvc.perform(get("/api/experiences/{id}", id)).andExpect(jsonPath("$.doneDate").value("2026-11-02"))
                .andExpect(jsonPath("$.endDate").value("2026-11-20")).andExpect(jsonPath("$.ongoing").value(false));
        // 종료일 없음: 하루짜리. 종료일이 비고 진행 중도 아니다.
        long single = create();
        mvc.perform(get("/api/experiences/{id}", single)).andExpect(jsonPath("$.endDate").doesNotExist())
                .andExpect(jsonPath("$.ongoing").value(false));
        // 같은 날이어도 된다
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("\"type\"", "\"endDate\":\"2026-11-02\",\"type\"")).andExpect(status().isCreated());
        // 수정: 진행 중으로 바꾸면 종료일이 지워진다
        send(org.springframework.http.HttpMethod.PATCH, "/api/experiences/" + id, BODY.replace("\"type\"", "\"ongoing\":true,\"type\""))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ongoing").value(true)).andExpect(jsonPath("$.endDate").doesNotExist());
        // 종료일이 시작일보다 빠르면 400, 진행 중인데 종료일이 있어도 400
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("\"type\"", "\"endDate\":\"2026-11-01\",\"type\""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        send(org.springframework.http.HttpMethod.PATCH, "/api/experiences/" + id, period.replace("\"type\"", "\"ongoing\":true,\"type\""))
                .andExpect(status().isBadRequest());
        // 목록 필터·정렬은 시작일(done_date) 기준 그대로
        mvc.perform(get("/api/experiences").param("from", "2026-11-02").param("to", "2026-11-02")).andExpect(jsonPath("$.totalElements").value(3));
    }
    // 12/21 QA: 시작일·종료일은 2000-01-01 ~ 서울 기준 오늘만 받는다. 수정(PATCH)도 같은 검사를 거친다.
    @Test void 날짜가_2000년_전이거나_오늘_이후면_400() throws Exception {
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul"));
        String tomorrow = today.plusDays(1).toString();
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("2026-11-02", today.toString())).andExpect(status().isCreated());
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("2026-11-02", "2000-01-01")).andExpect(status().isCreated());
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("2026-11-02", tomorrow))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("2026-11-02", "1999-12-31"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("\"type\"", "\"endDate\":\"" + tomorrow + "\",\"type\""))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
        long id = create();
        send(org.springframework.http.HttpMethod.PATCH, "/api/experiences/" + id, BODY.replace("2026-11-02", tomorrow))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
    }
    @Test void 한_일은_5000자까지_받고_넘으면_작성과_수정_모두_400() throws Exception {
        String fits = BODY.replace("\"task\":\"API\"", "\"task\":\"" + "가".repeat(5000) + "\"");
        String tooLong = BODY.replace("\"task\":\"API\"", "\"task\":\"" + "가".repeat(5001) + "\"");
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", fits).andExpect(status().isCreated());
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", tooLong).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("task"))
                .andExpect(jsonPath("$.fieldErrors[0].reason").value("한 일은 5,000자까지 적을 수 있어요."));
        send(org.springframework.http.HttpMethod.PATCH, "/api/experiences/" + create(), tooLong).andExpect(status().isBadRequest());
    }
    @Test void 새_경험_종류를_받고_모르는_종류는_400() throws Exception {
        for (String type : new String[] {"INTERN", "ACTIVITY", "CONTEST", "CERT", "PARTTIME", "OTHER"}) {
            send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("PROJECT", type)).andExpect(status().isCreated());
            mvc.perform(get("/api/experiences").param("type", type)).andExpect(jsonPath("$.totalElements").value(1));
        }
        send(org.springframework.http.HttpMethod.POST, "/api/experiences", BODY.replace("PROJECT", "NOPE")).andExpect(status().isBadRequest());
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
    long analysis(String start, String end) throws Exception {
        var response = mvc.perform(post("/api/analyses").with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content("{\"periodStart\":\"" + start + "\",\"periodEnd\":\"" + end + "\"}"))
            .andExpect(status().isCreated()).andReturn().getResponse();
        return json.readTree(response.getContentAsString()).get("id").asLong();
    }
    String stored(long analysisId) { return db.queryForObject("SELECT status FROM analysis_snapshot WHERE id=?", String.class, analysisId); }
    void markCurrent(long analysisId) { db.update("UPDATE analysis_snapshot SET status='CURRENT' WHERE id=?", analysisId); }
    @Test void 경험을_추가_수정_삭제하면_날짜를_포함하는_분석이_STALE로_표시된다() throws Exception {
        // 분석은 근거가 하나라도 있어야 만들어지므로 두 기간에 미리 경험을 하나씩 둔다
        for (String date : new String[]{"2026-11-03", "2026-11-20"}) {
            db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,?,'SELF','기존')", user, date);
            long seeded = db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
            db.update("INSERT INTO experience_competency (experience_id,competency_id,level) VALUES (?,1,2)", seeded);
            db.update("INSERT INTO checkin (user_id,experience_id,reason,done_date) VALUES (?,?,'OTHER',?)", user, seeded, date);
        }
        long inRange = analysis("2026-11-01", "2026-11-14");
        long outOfRange = analysis("2026-11-15", "2026-11-28");
        org.assertj.core.api.Assertions.assertThat(stored(inRange)).isEqualTo("CURRENT");
        // 추가: 체크아웃 없이 경험만 더해도 STALE
        long id = create();
        org.assertj.core.api.Assertions.assertThat(stored(inRange)).isEqualTo("STALE");
        org.assertj.core.api.Assertions.assertThat(stored(outOfRange)).isEqualTo("CURRENT");
        sqlSession.clearCache();
        mvc.perform(get("/api/analyses/{id}", inRange)).andExpect(jsonPath("$.status").value("STALE"));
        // 수정: 날짜를 다른 기간으로 옮기면 옛 날짜의 분석과 새 날짜의 분석이 모두 STALE
        markCurrent(inRange);
        mvc.perform(patch("/api/experiences/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content(BODY.replace("2026-11-02", "2026-11-22"))).andExpect(status().isOk());
        org.assertj.core.api.Assertions.assertThat(stored(inRange)).isEqualTo("STALE");
        org.assertj.core.api.Assertions.assertThat(stored(outOfRange)).isEqualTo("STALE");
        // 삭제: 그 날짜를 포함하는 분석이 STALE
        markCurrent(inRange); markCurrent(outOfRange);
        mvc.perform(delete("/api/experiences/{id}", id).with(this::csrf)).andExpect(status().isNoContent());
        org.assertj.core.api.Assertions.assertThat(stored(inRange)).isEqualTo("CURRENT");
        org.assertj.core.api.Assertions.assertThat(stored(outOfRange)).isEqualTo("STALE");
    }
    @Test void 경험_날짜를_고치면_같이_남긴_체크아웃만_새_날짜로_옮긴다() throws Exception {
        long id = create(), other = create();
        for (Object[] row : new Object[][]{{id, "2026-11-02"}, {id, "2026-11-10"}, {other, "2026-11-02"}})
            db.update("INSERT INTO checkin (user_id,experience_id,reason,done_date) VALUES (?,?,'OTHER',?)", user, row[0], row[1]);
        // 날짜가 그대로면 체크아웃도 그대로다
        mvc.perform(patch("/api/experiences/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isOk());
        org.assertj.core.api.Assertions.assertThat(checkinDates(id)).containsExactly("2026-11-02", "2026-11-10");
        // 경험 날짜와 같던 체크아웃만 옮기고, 나중에 추가한 것(11/10)과 다른 경험의 것은 그대로 둔다
        mvc.perform(patch("/api/experiences/{id}", id).with(this::csrf).contentType(MediaType.APPLICATION_JSON)
            .content(BODY.replace("2026-11-02", "2026-11-05"))).andExpect(status().isOk());
        org.assertj.core.api.Assertions.assertThat(checkinDates(id)).containsExactly("2026-11-05", "2026-11-10");
        org.assertj.core.api.Assertions.assertThat(checkinDates(other)).containsExactly("2026-11-02");
    }
    private java.util.List<String> checkinDates(long experienceId) {
        return db.queryForList("SELECT done_date FROM checkin WHERE experience_id = ? ORDER BY done_date", java.time.LocalDate.class, experienceId)
            .stream().map(Object::toString).toList();
    }
    @Test void 유효하지_않은_태그는_저장하지_않는다() throws Exception {
        for (String tags : new String[]{"null", "[{\"competencyId\":1,\"level\":3}]", "[{\"competencyId\":999999,\"level\":1}]", "[{\"competencyId\":1,\"level\":1},{\"competencyId\":1,\"level\":2}]"}) {
            String body = "{\"doneDate\":\"2026-11-02\",\"type\":\"PROJECT\",\"task\":\"API\",\"competencies\":" + tags + "}";
            mvc.perform(post("/api/experiences").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        }
    }
    @Test void 역량_태그_없이도_경험을_저장한다() throws Exception {
        String body = "{\"doneDate\":\"2026-11-02\",\"type\":\"PROJECT\",\"task\":\"API\",\"competencies\":[]}";
        String res = mvc.perform(post("/api/experiences").with(this::csrf).contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long id = json.readTree(res).get("id").asLong();
        mvc.perform(get("/api/experiences/{id}", id)).andExpect(status().isOk()).andExpect(jsonPath("$.competencies.length()").value(0));
    }
    // 목록 검색·직무 조건 (디자인 v2). 시드: 역량 1 서버 프로그램 구현=백엔드(1), 4 SQL 활용=백엔드(1)·데이터(3), 8 화면 구현=프론트엔드(2)
    private long seed(long owner, String date, String title, String task, int... competencyIds) {
        db.update("INSERT INTO experience (user_id,done_date,type,task,title) VALUES (?,?,'PROJECT',?,?)", owner, date, task, title);
        long id = db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
        for (int c : competencyIds) db.update("INSERT INTO experience_competency (experience_id,competency_id,level) VALUES (?,?,2)", id, c);
        return id;
    }
    private java.util.List<Long> listed(String... params) throws Exception {
        var request = get("/api/experiences");
        for (int i = 0; i < params.length; i += 2) request.param(params[i], params[i + 1]);
        var body = json.readTree(mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        java.util.List<Long> ids = new java.util.ArrayList<>();
        body.get("content").forEach(row -> ids.add(row.get("id").asLong()));
        org.assertj.core.api.Assertions.assertThat(body.get("totalElements").asLong()).isEqualTo(ids.size());
        return ids;
    }
    private long otherUser() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('other-search','x','other','other-s')");
        return db.queryForObject("SELECT id FROM users WHERE login_id='other-search'", Long.class);
    }
    @Test void 검색어는_제목_한_일_역량_이름에서_찾고_남의_기록은_나오지_않는다() throws Exception {
        long byTitle = seed(user, "2026-11-01", "주문 결제", "정리했어요", 8);
        long byTask = seed(user, "2026-11-02", null, "주문 테이블을 나눴어요");
        long byCompetency = seed(user, "2026-11-03", "쿼리 연습", "연습했어요", 4);
        seed(otherUser(), "2026-11-04", "주문 결제", "주문", 4);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", " 주문 ")).containsExactly(byTask, byTitle);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "SQL 활용")).containsExactly(byCompetency);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "없는 말")).isEmpty();
        // 빈 검색어는 조건이 없는 것과 같다
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "  ")).isEqualTo(listed()).hasSize(3);
    }
    @Test void 검색어의_퍼센트_밑줄_느낌표는_글자_그대로_찾는다() throws Exception {
        long percent = seed(user, "2026-11-01", "응답 50% 단축", "a");
        long underscore = seed(user, "2026-11-02", "user_id 색인", "b");
        long bang = seed(user, "2026-11-03", "드디어 성공!", "c");
        seed(user, "2026-11-04", "아무 기호 없음", "d");
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "%")).containsExactly(percent);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "_")).containsExactly(underscore);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "!")).containsExactly(bang);
    }
    @Test void 직무로_거르면_그_직무의_역량이_붙은_기록만_한_번씩_나온다() throws Exception {
        long backend = seed(user, "2026-11-01", "서버", "a", 1, 4);
        long shared = seed(user, "2026-11-02", "쿼리", "b", 4);
        long frontend = seed(user, "2026-11-03", "화면", "c", 8);
        seed(user, "2026-11-04", "태그 없음", "d");
        seed(otherUser(), "2026-11-05", "남의 서버", "e", 1);
        // 역량 둘이 모두 백엔드여도 한 번만 나오고, 여러 직무에 속한 역량은 양쪽에서 나온다
        org.assertj.core.api.Assertions.assertThat(listed("jobRoleId", "1")).containsExactly(shared, backend);
        org.assertj.core.api.Assertions.assertThat(listed("jobRoleId", "2")).containsExactly(frontend);
        org.assertj.core.api.Assertions.assertThat(listed("jobRoleId", "3")).containsExactly(shared, backend);
        org.assertj.core.api.Assertions.assertThat(listed("jobRoleId", "999")).isEmpty();
    }
    @Test void 검색어와_직무는_기존_조건_정렬_페이지와_겹쳐_쓴다() throws Exception {
        long first = seed(user, "2026-11-01", "주문 서버", "a", 1);
        long second = seed(user, "2026-11-02", "주문 쿼리", "b", 4);
        seed(user, "2026-11-03", "주문 화면", "c", 8);
        seed(user, "2026-12-01", "주문 서버 개선", "d", 1);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "주문", "jobRoleId", "1", "to", "2026-11-30", "type", "PROJECT", "sort", "doneDate,asc"))
            .containsExactly(first, second);
        org.assertj.core.api.Assertions.assertThat(listed("keyword", "주문", "jobRoleId", "1", "competencyId", "4")).containsExactly(second);
        mvc.perform(get("/api/experiences").param("keyword", "주문").param("jobRoleId", "1").param("page", "1").param("size", "2"))
            .andExpect(jsonPath("$.totalElements").value(3)).andExpect(jsonPath("$.content.length()").value(1))
            .andExpect(jsonPath("$.content[0].id").value(first));
    }
    @Test void 잘못된_직무와_너무_긴_검색어는_400() throws Exception {
        mvc.perform(get("/api/experiences").param("jobRoleId", "0")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mvc.perform(get("/api/experiences").param("jobRoleId", "abc")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/experiences").param("keyword", "가".repeat(50))).andExpect(status().isOk());
        mvc.perform(get("/api/experiences").param("keyword", "가".repeat(51))).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_KEYWORD"));
    }
}
