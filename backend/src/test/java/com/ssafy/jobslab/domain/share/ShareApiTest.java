package com.ssafy.jobslab.domain.share;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mybatis.spring.SqlSessionTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.jayway.jsonpath.JsonPath;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.share.service.ShareTokens;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * JL15 멘토 읽기 전용 공유 API (WD-01). 설계 2.8 의 검증 표를 한 줄씩 확인한다.
 * 사용자: a(주인) · b(다른 회원) · 비로그인(멘토). 이름·닉네임·표시 글자는 모두 가짜 값이다.
 * <p>
 * 데이터(백엔드 직무, 11/01~11/14): 경험 2건(역량 1·4 / 1·2) → 경험 점수 35.7, 선호 68.8(체크아웃 3건), 4분면 EXPAND_EXPERIENCE, 근거 2건.
 * 프론트엔드(직무 2)는 경험 1건뿐이라 보류(EXPERIENCE_COUNT_LT_2)이고 점수가 없다.
 * 금지 표시(SECRET, 이름, 로그인 아이디, 브리핑 문구)는 경험의 결과물 링크·체크아웃 메모·AI 브리핑 결과·users 행에 넣어 두고
 * 공개 응답 본문에 한 글자도 나오면 안 된다고 확인한다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@ExtendWith(OutputCaptureExtension.class)
class ShareApiTest {

    static final String SECRET = "SHARE-SECRET-MARK";
    static final String BRIEFING_MARK = "BRIEFING-SECRET-MARK";
    static final String REAL_NAME = "비공개이름";
    static final String OWNER_LOGIN = "share-owner-login";
    static final String OWNER_NICKNAME = "공유자닉";
    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    static final String PERIOD = "{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}";

    /** 공개 응답의 키는 이것이 전부다 (허용 목록). 근거 경험을 켜면 experiences 가 더해진다. */
    static final Set<String> PUBLIC_KEYS = new TreeSet<>(Set.of("jobRoleName", "periodStart", "periodEnd", "status", "experienceScore",
            "preferenceScore", "quadrant", "holdReason", "evidenceCount", "sharedBy", "expiresAt"));
    static final Set<String> EXPERIENCE_KEYS = new TreeSet<>(Set.of("doneDate", "type", "task", "competencies"));

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @Autowired WithdrawalService withdrawals;
    /** 테스트 전체가 한 트랜잭션이라 MyBatis 1차 캐시가 남는다. JdbcTemplate 으로 원본을 바꾼 뒤 비운다 (AnalysisApiTest 와 같다). */
    @Autowired SqlSessionTemplate sqlSession;

    long a, b;
    long analysisId, bAnalysisId, experience1, experience2;

    // ---- 도우미 ----

    // FollowApiTest·TeamApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    ResultActions send(String login, MockHttpServletRequestBuilder builder, String body) throws Exception {
        if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(builder.with(user(login)).with(this::realCsrf));
    }

    ResultActions read(String login, String path, Object... vars) throws Exception {
        return mvc.perform(get(path, vars).with(user(login)));
    }

    /** 비로그인(멘토)이 링크로 연다. 로그인도 세션도 쿠키도 없다. */
    ResultActions open(String token) throws Exception {
        return mvc.perform(get("/api/shared/{token}", token));
    }

    JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    String shareBody(long analysis, long jobRole, boolean includeExperiences, boolean showNickname, Integer days) {
        return "{\"analysisId\":" + analysis + ",\"jobRoleId\":" + jobRole + ",\"includeExperiences\":" + includeExperiences
                + ",\"showNickname\":" + showNickname + (days == null ? "" : ",\"expiresInDays\":" + days) + "}";
    }

    /** 만들기 201 + 응답 본문. */
    JsonNode createShare(String login, long analysis, long jobRole, boolean includeExperiences, boolean showNickname, Integer days) throws Exception {
        return body(send(login, post("/api/shares"), shareBody(analysis, jobRole, includeExperiences, showNickname, days))
                .andExpect(status().isCreated()));
    }

    long newUser(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), REAL_NAME, nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long newExperience(long owner, String doneDate, String task) {
        db.update("INSERT INTO experience (user_id,done_date,type,task,output_link) VALUES (?,?,'PROJECT',?,?)", owner, java.sql.Date.valueOf(doneDate), task, "https://example.com/" + SECRET);
        return db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
    }

    void tag(long experience, long competency, int level) {
        db.update("INSERT INTO experience_competency (experience_id,competency_id,level) VALUES (?,?,?)", experience, competency, level);
    }

    void checkin(long owner, long experience, int retryIntent, String doneDate) {
        db.update("INSERT INTO checkin (user_id,experience_id,job_role_id,reason,retry_intent,immersion,difficulty,done_date) VALUES (?,?,1,'DONE',?,3,?,?)",
                owner, experience, retryIntent, SECRET, java.sql.Date.valueOf(doneDate));
    }

    long analyze(String login) throws Exception {
        return body(send(login, post("/api/analyses"), PERIOD).andExpect(status().isCreated())).get("id").asLong();
    }

    @BeforeEach void data() throws Exception {
        a = newUser(OWNER_LOGIN, OWNER_NICKNAME);
        b = newUser("share-b", "다른닉");
        experience1 = newExperience(a, "2026-11-02", "회원 API 만들기");
        experience2 = newExperience(a, "2026-11-03", "주문 조회 쿼리 튜닝");
        tag(experience1, 1, 2);
        tag(experience1, 4, 1);
        tag(experience2, 1, 1);
        tag(experience2, 2, 2);
        checkin(a, experience1, 4, "2026-11-02");
        checkin(a, experience1, 5, "2026-11-02");
        checkin(a, experience2, 3, "2026-11-03");
        long bExperience = newExperience(b, "2026-11-04", "B 의 경험");
        tag(bExperience, 1, 2);
        analysisId = analyze(OWNER_LOGIN);
        bAnalysisId = analyze("share-b");
        // AI 브리핑 결과: 공유 응답 어디에도 나오면 안 된다
        db.update("INSERT INTO ai_job (owner_id,snapshot_id,job_role_id,feature,status,idempotency_key) VALUES (?,?,1,'BRIEFING','SUCCEEDED','share-briefing')", a, analysisId);
        long job = db.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
        db.update("INSERT INTO ai_result (ai_job_id,body,validated) VALUES (?,?,TRUE)", job, "{\"summary\":\"" + BRIEFING_MARK + "\"}");
    }

    // 주인(OWNER_LOGIN)으로 보내는 요청
    ResultActions ownerSend(MockHttpServletRequestBuilder builder, String body) throws Exception { return send(OWNER_LOGIN, builder, body); }

    JsonNode create(boolean includeExperiences, boolean showNickname) throws Exception {
        return createShare(OWNER_LOGIN, analysisId, 1, includeExperiences, showNickname, null);
    }

    String token(JsonNode created) { return created.get("token").asString(); }
    long id(JsonNode created) { return created.get("id").asLong(); }

    Set<String> keysOf(String jsonText, String path) {
        Object read = JsonPath.read(jsonText, path);
        @SuppressWarnings("unchecked") Map<String, Object> map = (Map<String, Object>) read;
        return new TreeSet<>(map.keySet());
    }

    // ================= 만들기 =================

    @Test void 만들기는_201과_43자_토큰을_한_번만_주고_DB에는_해시만_남는다() throws Exception {
        JsonNode created = body(ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, null))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.token").value(org.hamcrest.Matchers.matchesPattern("[A-Za-z0-9_-]{43}")))
                .andExpect(jsonPath("$.sharePath").value(org.hamcrest.Matchers.startsWith("/shared/")))
                .andExpect(jsonPath("$.expiresAt").isString()));
        String token = token(created);
        assertThat(created.get("sharePath").asString()).isEqualTo("/shared/" + token);
        assertThat(created.propertyNames()).containsExactlyInAnyOrder("id", "token", "sharePath", "expiresAt");

        // DB 의 어느 칸에도 원문이 없고, token_hash 는 원문의 SHA-256 이다
        Map<String, Object> row = db.queryForMap("SELECT * FROM share_link WHERE id=?", id(created));
        assertThat(row.get("token_hash")).isEqualTo(ShareTokens.hash(token));
        assertThat(row.values().stream().map(String::valueOf).toList()).noneMatch(v -> v.contains(token));
        assertThat(row.get("owner_id")).isEqualTo(a);
        assertThat(row.get("snapshot_id")).isEqualTo(analysisId);
        assertThat(row.get("view_count")).isEqualTo(0);
        assertThat(row.get("revoked_at")).isNull();
    }

    @Test void 만료를_고르지_않으면_7일이고_1_7_30일은_그대로_된다() throws Exception {
        LocalDateTime before = LocalDateTime.now(SEOUL);
        assertThat(expiresIn(createShare(OWNER_LOGIN, analysisId, 1, false, false, null), before)).isEqualTo(7);
        assertThat(expiresIn(createShare(OWNER_LOGIN, analysisId, 1, false, false, 1), before)).isEqualTo(1);
        assertThat(expiresIn(createShare(OWNER_LOGIN, analysisId, 1, false, false, 7), before)).isEqualTo(7);
        assertThat(expiresIn(createShare(OWNER_LOGIN, analysisId, 1, false, false, 30), before)).isEqualTo(30);
    }

    long expiresIn(JsonNode created, LocalDateTime before) {
        LocalDateTime expires = LocalDateTime.parse(created.get("expiresAt").asString());
        return Duration.between(before, expires).plusMinutes(1).toDays();
    }

    @Test void 만료_일수가_1_7_30이_아니면_400_INVALID_EXPIRY() throws Exception {
        for (int days : new int[] { 0, 2, 8, 29, 31, 365, -7 }) {
            ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, days)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_EXPIRY"));
        }
        assertThat(count("SELECT COUNT(*) FROM share_link")).isZero();
    }

    @Test void 필수값이_없으면_400_VALIDATION_FAILED() throws Exception {
        ownerSend(post("/api/shares"), "{\"jobRoleId\":1}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        ownerSend(post("/api/shares"), "{\"analysisId\":" + analysisId + "}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        ownerSend(post("/api/shares"), "{\"analysisId\":0,\"jobRoleId\":1}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        assertThat(count("SELECT COUNT(*) FROM share_link")).isZero();
    }

    @Test void 남의_분석과_없는_분석은_404_ANALYSIS_NOT_FOUND() throws Exception {
        send("share-b", post("/api/shares"), shareBody(analysisId, 1, false, false, null)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
        ownerSend(post("/api/shares"), shareBody(999999, 1, false, false, null)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
        assertThat(count("SELECT COUNT(*) FROM share_link")).isZero();
    }

    @Test void 분석에_없는_직무는_404_JOB_ROLE_NOT_FOUND() throws Exception {
        ownerSend(post("/api/shares"), shareBody(analysisId, 999, false, false, null)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
    }

    @Test void 비로그인은_만들기_목록_회수_다시_만들기가_모두_401() throws Exception {
        long share = id(create(false, false));
        mvc.perform(post("/api/shares").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(shareBody(analysisId, 1, false, false, null)))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/shares")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/shares/{id}", share).with(this::realCsrf)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/shares/{id}/renew", share).with(this::realCsrf)).andExpect(status().isUnauthorized());
        assertThat(count("SELECT COUNT(*) FROM share_link WHERE revoked_at IS NULL")).isEqualTo(1);
    }

    @Test void 근거가_지워진_분석은_409_ANALYSIS_INVALIDATED() throws Exception {
        db.update("DELETE FROM checkin WHERE experience_id=?", experience1);
        db.update("DELETE FROM experience_competency WHERE experience_id=?", experience1);
        db.update("DELETE FROM experience WHERE id=?", experience1);
        sqlSession.clearCache();
        ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, null)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ANALYSIS_INVALIDATED"));
        assertThat(count("SELECT COUNT(*) FROM share_link")).isZero();
    }

    @Test void 열려_있는_공유가_5개면_6번째는_409_SHARE_LIMIT이고_회수하거나_만료되면_다시_만들_수_있다() throws Exception {
        JsonNode first = create(false, false);
        for (int i = 0; i < 4; i++) create(false, false);
        ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, null)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SHARE_LIMIT"));
        assertThat(count("SELECT COUNT(*) FROM share_link")).isEqualTo(5);

        // 남의 공유는 내 열린 개수에 세지 않는다
        createShare("share-b", bAnalysisId, 1, false, false, null);

        // 하나를 회수하면 다시 만들 수 있다
        ownerSend(delete("/api/shares/{id}", id(first)), null).andExpect(status().isNoContent());
        create(false, false);
        ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, null)).andExpect(status().isConflict());

        // 하나가 만료돼도 다시 만들 수 있다
        long open = db.queryForObject("SELECT MIN(id) FROM share_link WHERE owner_id=? AND revoked_at IS NULL", Long.class, a);
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusMinutes(1)), open);
        create(false, false);
    }

    // ================= 공개 조회 =================

    @Test void 만들자마자_비로그인도_200이고_응답의_키는_허용_목록_그대로다() throws Exception {
        String token = token(create(false, false));
        MvcResult result = open(token).andExpect(status().isOk())
                .andExpect(jsonPath("$.jobRoleName").value("백엔드"))
                .andExpect(jsonPath("$.periodStart").value("2026-11-01"))
                .andExpect(jsonPath("$.periodEnd").value("2026-11-14"))
                .andExpect(jsonPath("$.status").value("CURRENT"))
                .andExpect(jsonPath("$.experienceScore").value(35.7))
                .andExpect(jsonPath("$.preferenceScore").value(68.8))
                .andExpect(jsonPath("$.quadrant").value("EXPAND_EXPERIENCE"))
                .andExpect(jsonPath("$.holdReason").doesNotExist())
                .andExpect(jsonPath("$.evidenceCount").value(2))
                .andExpect(jsonPath("$.sharedBy").value("익명의 탐색자"))
                .andExpect(jsonPath("$.expiresAt").isString())
                .andExpect(jsonPath("$.experiences").doesNotExist())
                .andReturn();
        String text = result.getResponse().getContentAsString();
        // 키 자체가 허용 목록과 정확히 같다: 새 칸이 몰래 더해지면 이 줄이 깨진다
        assertThat(keysOf(text, "$")).isEqualTo(PUBLIC_KEYS);
        assertThat(JsonPath.<Map<String, Object>>read(text, "$")).as("experiences 는 빈 배열이 아니라 키 자체가 없다").doesNotContainKey("experiences");
    }

    @Test void 보류_직무는_점수와_4분면_없이_보류_이유가_나온다() throws Exception {
        String token = token(createShare(OWNER_LOGIN, analysisId, 2, false, false, null));
        String text = open(token).andExpect(status().isOk())
                .andExpect(jsonPath("$.jobRoleName").value("프론트엔드"))
                .andExpect(jsonPath("$.experienceScore").doesNotExist())
                .andExpect(jsonPath("$.quadrant").doesNotExist())
                .andExpect(jsonPath("$.holdReason").value("EXPERIENCE_COUNT_LT_2"))
                .andExpect(jsonPath("$.evidenceCount").value(1))
                .andReturn().getResponse().getContentAsString();
        assertThat(keysOf(text, "$")).as("값이 null 이어도 같은 키 모양").isEqualTo(PUBLIC_KEYS);
    }

    @Test void 닉네임을_켜면_닉네임이_나오고_끄면_익명이다() throws Exception {
        open(token(create(false, true))).andExpect(status().isOk()).andExpect(jsonPath("$.sharedBy").value(OWNER_NICKNAME));
        open(token(create(false, false))).andExpect(status().isOk()).andExpect(jsonPath("$.sharedBy").value("익명의 탐색자"));
    }

    @Test void 근거_경험을_켜면_날짜_종류_작업_역량_태그만_나온다() throws Exception {
        String token = token(create(true, false));
        String text = open(token).andExpect(status().isOk())
                .andExpect(jsonPath("$.experiences", hasSize(2)))
                .andExpect(jsonPath("$.experiences[0].doneDate").value("2026-11-02"))
                .andExpect(jsonPath("$.experiences[0].type").value("PROJECT"))
                .andExpect(jsonPath("$.experiences[0].task").value("회원 API 만들기"))
                .andExpect(jsonPath("$.experiences[0].competencies", hasSize(2)))
                .andExpect(jsonPath("$.experiences[0].competencies[0].name").value("서버 프로그램 구현"))
                .andExpect(jsonPath("$.experiences[0].competencies[0].level").value(2))
                .andExpect(jsonPath("$.experiences[1].task").value("주문 조회 쿼리 튜닝"))
                .andReturn().getResponse().getContentAsString();
        Set<String> expectedTop = new TreeSet<>(PUBLIC_KEYS);
        expectedTop.add("experiences");
        assertThat(keysOf(text, "$")).isEqualTo(expectedTop);
        assertThat(keysOf(text, "$.experiences[0]")).isEqualTo(EXPERIENCE_KEYS);
        assertThat(keysOf(text, "$.experiences[0].competencies[0]")).isEqualTo(new TreeSet<>(Set.of("name", "level")));
    }

    @Test void 응답_본문에_금지_항목이_한_글자도_없다() throws Exception {
        for (boolean include : new boolean[] { false, true }) {
            String token = token(create(include, true));
            String text = open(token).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
            assertThat(text).as("include=" + include)
                    .doesNotContain(SECRET)              // 결과물 링크·체크아웃 메모
                    .doesNotContain(BRIEFING_MARK)       // AI 브리핑 문장
                    .doesNotContain(REAL_NAME)           // 실명
                    .doesNotContain(OWNER_LOGIN)         // 로그인 아이디
                    .doesNotContain(token)               // 토큰 원문도 응답에 되돌려 주지 않는다
                    .doesNotContain("briefing", "checkin", "outputLink", "loginId", "analysisId", "snapshotId", "userId", "ownerId", "jobRoleId", "token");
            // 숫자 id 가 될 만한 칸(id, *Id)이 하나도 없다
            assertThat(text).doesNotContainPattern("\"[a-zA-Z]*[iI]d\"\\s*:");
        }
    }

    @Test void 형식이_틀린_토큰은_404이고_없는_토큰과_본문이_같다() throws Exception {
        String unknown = body(open(ShareTokens.generate()).andExpect(status().isNotFound())).toString();
        for (String bad : List.of("abc", "a".repeat(42), "a".repeat(44), "a".repeat(42) + "+", "a".repeat(42) + "=", "가".repeat(43), "a.b")) {
            String got = body(open(bad).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"))).toString();
            // requestId 는 요청마다 다르다. 코드와 문구가 같으면 구분할 수 없다
            assertThat(JsonPath.<String>read(got, "$.message")).as(bad).isEqualTo(JsonPath.<String>read(unknown, "$.message"));
        }
    }

    @Test void 회수한_링크는_404이고_없는_링크와_구분되지_않는다() throws Exception {
        JsonNode created = create(false, false);
        open(token(created)).andExpect(status().isOk());
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        String revoked = open(token(created)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND")).andReturn().getResponse().getContentAsString();
        String unknown = open(ShareTokens.generate()).andExpect(status().isNotFound()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<String>read(revoked, "$.message")).isEqualTo(JsonPath.<String>read(unknown, "$.message"));
    }

    @Test void 만료된_링크는_410_SHARE_EXPIRED() throws Exception {
        JsonNode created = create(false, false);
        open(token(created)).andExpect(status().isOk());
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusSeconds(1)), id(created));
        open(token(created)).andExpect(status().isGone()).andExpect(jsonPath("$.code").value("SHARE_EXPIRED"));
    }

    @Test void 회수가_만료보다_앞선다_회수한_뒤_만료돼도_404() throws Exception {
        JsonNode created = create(false, false);
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusDays(1)), id(created));
        open(token(created)).andExpect(status().isNotFound());
    }

    @Test void 기록을_고친_뒤에는_STALE로_보이고_근거를_지우면_410_SHARE_UNAVAILABLE() throws Exception {
        String token = token(create(true, false));
        db.update("UPDATE experience SET revision = revision + 1 WHERE id=?", experience1);
        sqlSession.clearCache();
        open(token).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("STALE"));

        db.update("DELETE FROM checkin WHERE experience_id=?", experience2);
        db.update("DELETE FROM experience_competency WHERE experience_id=?", experience2);
        db.update("DELETE FROM experience WHERE id=?", experience2);
        sqlSession.clearCache();
        long views = count("SELECT view_count FROM share_link WHERE token_hash=?", ShareTokens.hash(token));
        open(token).andExpect(status().isGone()).andExpect(jsonPath("$.code").value("SHARE_UNAVAILABLE"));
        assertThat(count("SELECT view_count FROM share_link WHERE token_hash=?", ShareTokens.hash(token))).as("실패한 조회는 세지 않는다").isEqualTo(views);
    }

    @Test void 열람_횟수는_성공한_조회만_올리고_마지막_열람_시각이_남는다() throws Exception {
        JsonNode created = create(false, false);
        String token = token(created);
        open(token).andExpect(status().isOk());
        open(token).andExpect(status().isOk());
        open("a".repeat(43)).andExpect(status().isNotFound());
        read(OWNER_LOGIN, "/api/shares").andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].viewCount").value(2))
                .andExpect(jsonPath("$.content[0].lastViewedAt").isString());
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusSeconds(1)), id(created));
        open(token).andExpect(status().isGone());
        assertThat(count("SELECT view_count FROM share_link WHERE id=?", id(created))).isEqualTo(2);
    }

    @Test void 공개_조회는_성공_404_410_모두_쿠키와_세션을_만들지_않고_헤더가_고정이다() throws Exception {
        JsonNode created = create(false, false);
        String token = token(created);
        String revokedToken = token(create(false, false));
        ownerSend(delete("/api/shares/{id}", db.queryForObject("SELECT MAX(id) FROM share_link", Long.class)), null).andExpect(status().isNoContent());
        JsonNode expired = create(false, false);
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusSeconds(1)), id(expired));

        record Case(String name, String path, int status) {}
        for (Case c : List.of(new Case("200", token, 200), new Case("404 회수", revokedToken, 404), new Case("404 형식", "abc", 404),
                new Case("404 없음", ShareTokens.generate(), 404), new Case("410 만료", token(expired), 410))) {
            MvcResult result = open(c.path()).andExpect(status().is(c.status())).andReturn();
            assertSharedHeaders(c.name(), result);
            assertThat(result.getRequest().getSession(false)).as(c.name() + " 세션을 만들지 않는다").isNull();
        }
        // 로그인한 주인이 열어도 같다
        MvcResult asOwner = mvc.perform(get("/api/shared/{token}", token).with(user(OWNER_LOGIN))).andExpect(status().isOk()).andReturn();
        assertSharedHeaders("주인", asOwner);
        assertThat(asOwner.getRequest().getSession(false)).isNull();
    }

    void assertSharedHeaders(String name, MvcResult result) {
        MockHttpServletResponse response = result.getResponse();
        assertThat(response.getHeader("Set-Cookie")).as(name + " Set-Cookie").isNull();
        assertThat(response.getCookies()).as(name + " 쿠키").isEmpty();
        assertThat(response.getHeaders("Cache-Control")).as(name + " Cache-Control").containsExactly("no-store");
        assertThat(response.getHeader("X-Robots-Tag")).as(name + " X-Robots-Tag").isEqualTo("noindex");
        assertThat(response.getHeader("Referrer-Policy")).as(name + " Referrer-Policy").isEqualTo("no-referrer");
    }

    @Test void 공유_경로는_읽기만_된다_쓰기_메서드는_거부되고_원본과_공유_행이_그대로다() throws Exception {
        String token = token(create(true, false));
        String before = fingerprint();
        for (MockHttpServletRequestBuilder builder : List.of(post("/api/shared/{t}", token), put("/api/shared/{t}", token),
                patch("/api/shared/{t}", token), delete("/api/shared/{t}", token))) {
            // 비로그인 (CSRF 쿠키·헤더가 맞아도) → 인증 규칙에 걸린다
            int guest = mvc.perform(builder.with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse().getStatus();
            assertThat(guest).as("비로그인 " + builder).isIn(401, 403, 405);
        }
        for (MockHttpServletRequestBuilder builder : List.of(post("/api/shared/{t}", token), put("/api/shared/{t}", token),
                patch("/api/shared/{t}", token), delete("/api/shared/{t}", token))) {
            // 로그인한 주인도 이 경로에는 쓰기가 없다 (405 또는 401·403)
            int owner = mvc.perform(builder.with(user(OWNER_LOGIN)).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{}")).andReturn().getResponse().getStatus();
            assertThat(owner).as("주인 " + builder).isIn(401, 403, 404, 405);
        }
        assertThat(fingerprint()).isEqualTo(before);
        open(token).andExpect(status().isOk());
    }

    String fingerprint() {
        return String.join("|", db.queryForList("SELECT * FROM share_link ORDER BY id").toString(),
                db.queryForList("SELECT * FROM experience ORDER BY id").toString(),
                db.queryForList("SELECT * FROM experience_competency ORDER BY experience_id, competency_id").toString(),
                db.queryForList("SELECT * FROM analysis_snapshot ORDER BY id").toString(),
                db.queryForList("SELECT * FROM analysis_score ORDER BY id").toString(),
                db.queryForList("SELECT * FROM analysis_evidence ORDER BY id").toString(),
                db.queryForList("SELECT * FROM checkin ORDER BY id").toString());
    }

    @Test void 토큰_원문은_서버_로그에_남지_않는다(CapturedOutput output) throws Exception {
        JsonNode created = create(true, true);
        String token = token(created);
        String revoked = token(create(false, false));
        ownerSend(delete("/api/shares/{id}", db.queryForObject("SELECT MAX(id) FROM share_link", Long.class)), null).andExpect(status().isNoContent());
        open(token).andExpect(status().isOk());
        open(revoked).andExpect(status().isNotFound());
        open("a".repeat(43)).andExpect(status().isNotFound());
        mvc.perform(post("/api/shared/{t}", token).with(this::realCsrf)).andReturn();
        ownerSend(post("/api/shares/{id}/renew", id(created)), null).andExpect(status().isCreated());
        assertThat(output.getAll()).doesNotContain(token).doesNotContain(revoked);
    }

    @Test void 탈퇴하면_공유_링크는_404다() throws Exception {
        String token = token(create(false, false));
        open(token).andExpect(status().isOk());
        withdrawals.withdraw(a, "password123");
        sqlSession.clearCache();
        open(token).andExpect(status().isNotFound());
        assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", a)).isZero();
    }

    // ================= 목록·회수 =================

    @Test void 목록은_토큰도_분석_id도_없이_상태와_열람_정보만_준다() throws Exception {
        JsonNode open = create(true, true);
        JsonNode revoked = create(false, false);
        JsonNode expired = createShare(OWNER_LOGIN, analysisId, 2, false, false, 1);
        ownerSend(delete("/api/shares/{id}", id(revoked)), null).andExpect(status().isNoContent());
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusMinutes(5)), id(expired));
        createShare("share-b", bAnalysisId, 1, false, false, null);

        String text = read(OWNER_LOGIN, "/api/shares").andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content", hasSize(3)))
                .andReturn().getResponse().getContentAsString();
        // 최근 만든 순: expired(2), revoked(1), open(0)
        assertThat(JsonPath.<List<Integer>>read(text, "$.content[*].id").stream().map(Integer::longValue).toList())
                .containsExactly(id(expired), id(revoked), id(open));
        assertThat(JsonPath.<List<String>>read(text, "$.content[*].status")).containsExactly("EXPIRED", "REVOKED", "OPEN");
        assertThat(keysOf(text, "$.content[0]")).isEqualTo(new TreeSet<>(Set.of("id", "jobRole", "status", "expiresAt", "createdAt", "lastViewedAt",
                "viewCount", "includeExperiences", "showNickname", "copyable", "maskedLink")));
        assertThat(keysOf(text, "$.content[0].jobRole")).isEqualTo(new TreeSet<>(Set.of("id", "name")));
        assertThat(JsonPath.<String>read(text, "$.content[2].jobRole.name")).isEqualTo("백엔드");
        assertThat(JsonPath.<Boolean>read(text, "$.content[2].includeExperiences")).isTrue();
        assertThat(JsonPath.<Boolean>read(text, "$.content[2].showNickname")).isTrue();
        assertThat(text).doesNotContain(token(open)).doesNotContain(token(revoked)).doesNotContain("token").doesNotContain("analysisId").doesNotContain("snapshot");
    }

    @Test void 목록은_쪽을_나누고_잘못된_쪽_값은_400_INVALID_PAGE() throws Exception {
        for (int i = 0; i < 3; i++) create(false, false);
        read(OWNER_LOGIN, "/api/shares?page=0&size=2").andExpect(jsonPath("$.content", hasSize(2))).andExpect(jsonPath("$.totalElements").value(3));
        read(OWNER_LOGIN, "/api/shares?page=1&size=2").andExpect(jsonPath("$.content", hasSize(1)));
        for (String query : List.of("page=-1", "size=0", "size=51")) {
            read(OWNER_LOGIN, "/api/shares?" + query).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        }
    }

    /**
     * 기록이 50건을 넘으면 열려 있는 링크가 만든 순 첫 쪽 밖에 있을 수 있다. 화면(S-10 모달·S-31)은 쪽 내용을 세지 않고 openCount 를 쓴다.
     * 여기서는 가장 오래된 열린 링크 4개 뒤에 회수·만료된 기록 52건을 쌓아, 첫 쪽(50건)에는 열린 링크가 없게 만든다.
     */
    int historyRows(int count) {
        LocalDateTime base = LocalDateTime.now(SEOUL).plusMinutes(10);
        for (int i = 0; i < count; i++) {
            boolean revoked = i % 2 == 0;
            db.update("INSERT INTO share_link (owner_id,snapshot_id,job_role_id,token_hash,expires_at,revoked_at,created_at) VALUES (?,?,1,?,?,?,?)",
                    a, analysisId, String.format("%064d", 7000 + i),
                    Timestamp.valueOf(revoked ? LocalDateTime.now(SEOUL).plusDays(7) : LocalDateTime.now(SEOUL).minusDays(1)),
                    revoked ? Timestamp.valueOf(LocalDateTime.now(SEOUL)) : null,
                    Timestamp.valueOf(base.plusSeconds(i)));
        }
        return count;
    }

    @Test void 열린_개수는_쪽과_상관없이_전체_기준이라_열린_링크가_둘째_쪽에_있어도_맞다() throws Exception {
        for (int i = 0; i < 4; i++) create(false, false);
        historyRows(52);
        createShare("share-b", bAnalysisId, 1, false, false, null); // 남의 열린 링크는 세지 않는다

        String first = read(OWNER_LOGIN, "/api/shares?page=0&size=50").andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(56)).andExpect(jsonPath("$.content", hasSize(50)))
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<String>>read(first, "$.content[*].status")).doesNotContain("OPEN"); // 첫 쪽에는 열린 링크가 없다
        assertThat(JsonPath.<Integer>read(first, "$.openCount")).isEqualTo(4);

        String second = read(OWNER_LOGIN, "/api/shares?page=1&size=50").andExpect(jsonPath("$.content", hasSize(6)))
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<String>>read(second, "$.content[*].status").stream().filter("OPEN"::equals).count()).isEqualTo(4);
        assertThat(JsonPath.<Integer>read(second, "$.openCount")).isEqualTo(4);
        read(OWNER_LOGIN, "/api/shares?page=0&size=1").andExpect(jsonPath("$.openCount").value(4)); // 한 건만 받아도 전체 기준
        read("share-b", "/api/shares").andExpect(jsonPath("$.openCount").value(1));
        assertThat(keysOf(first, "$")).isEqualTo(new TreeSet<>(Set.of("content", "page", "size", "totalElements", "openCount")));
    }

    @Test void 열린_개수는_한도_검사와_같은_조건이라_5개면_만들기가_409이고_회수하거나_만료되면_줄어든다() throws Exception {
        List<JsonNode> open = new ArrayList<>();
        for (int i = 0; i < 5; i++) open.add(create(false, false));
        historyRows(52);
        read(OWNER_LOGIN, "/api/shares?page=0&size=1").andExpect(jsonPath("$.openCount").value(5));
        ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, null)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SHARE_LIMIT"));
        // 회수한 링크도, 만료된 링크도 열린 개수에서 빠진다(한도 검사가 세지 않는 것과 같다)
        ownerSend(delete("/api/shares/{id}", id(open.get(0))), null).andExpect(status().isNoContent());
        read(OWNER_LOGIN, "/api/shares?page=1&size=50").andExpect(jsonPath("$.openCount").value(4));
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusMinutes(1)), id(open.get(1)));
        read(OWNER_LOGIN, "/api/shares?page=0&size=1").andExpect(jsonPath("$.openCount").value(3));
        createShare(OWNER_LOGIN, analysisId, 1, false, false, null); // 한도 밑이라 다시 만들어진다
        read(OWNER_LOGIN, "/api/shares?page=0&size=1").andExpect(jsonPath("$.openCount").value(4));
    }

    @Test void 공유가_없으면_열린_개수는_0이다() throws Exception {
        read(OWNER_LOGIN, "/api/shares").andExpect(status().isOk()).andExpect(jsonPath("$.openCount").value(0)).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void 회수는_204이고_바로_404가_되며_되풀이해도_204() throws Exception {
        JsonNode created = create(false, false);
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        open(token(created)).andExpect(status().isNotFound());
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        read(OWNER_LOGIN, "/api/shares").andExpect(jsonPath("$.content[0].status").value("REVOKED"));
        assertThat(db.queryForObject("SELECT revoked_at FROM share_link WHERE id=?", Timestamp.class, id(created))).isNotNull();
    }

    @Test void 만료된_행을_회수해도_그대로_두고_204() throws Exception {
        JsonNode created = create(false, false);
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusMinutes(1)), id(created));
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT revoked_at FROM share_link WHERE id=?", Timestamp.class, id(created))).isNull();
        read(OWNER_LOGIN, "/api/shares").andExpect(jsonPath("$.content[0].status").value("EXPIRED"));
    }

    @Test void 남의_공유_회수와_다시_만들기는_404_SHARE_NOT_FOUND이고_링크는_그대로_열린다() throws Exception {
        JsonNode created = create(false, false);
        String before = fingerprint();
        send("share-b", delete("/api/shares/{id}", id(created)), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
        send("share-b", post("/api/shares/{id}/renew", id(created)), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
        ownerSend(delete("/api/shares/{id}", 999999), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
        assertThat(fingerprint()).isEqualTo(before);
        open(token(created)).andExpect(status().isOk());
        // 남의 목록에는 내 공유가 없다
        read("share-b", "/api/shares").andExpect(jsonPath("$.content", hasSize(0))).andExpect(jsonPath("$.totalElements").value(0));
    }

    // ================= 다시 만들기 =================

    @Test void 다시_만들기는_옛_링크를_404로_새_링크를_200으로_만들고_DB에는_해시만_남는다() throws Exception {
        JsonNode first = create(true, true);
        JsonNode renewed = body(ownerSend(post("/api/shares/{id}/renew", id(first)), null).andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").value(org.hamcrest.Matchers.matchesPattern("[A-Za-z0-9_-]{43}"))));
        assertThat(renewed.propertyNames()).containsExactlyInAnyOrder("id", "token", "sharePath", "expiresAt");
        assertThat(token(renewed)).isNotEqualTo(token(first));
        assertThat(id(renewed)).isNotEqualTo(id(first));
        open(token(first)).andExpect(status().isNotFound());
        // 같은 설정(분석·직무·근거 경험·닉네임)이 이어진다
        open(token(renewed)).andExpect(status().isOk()).andExpect(jsonPath("$.sharedBy").value(OWNER_NICKNAME)).andExpect(jsonPath("$.experiences", hasSize(2)));
        // DB: 옛 행은 회수, 새 행은 열림, 원문은 어디에도 없음
        assertThat(db.queryForObject("SELECT revoked_at FROM share_link WHERE id=?", Timestamp.class, id(first))).isNotNull();
        assertThat(db.queryForObject("SELECT revoked_at FROM share_link WHERE id=?", Timestamp.class, id(renewed))).isNull();
        assertThat(db.queryForList("SELECT * FROM share_link").toString()).doesNotContain(token(first)).doesNotContain(token(renewed));
        assertThat(db.queryForObject("SELECT token_hash FROM share_link WHERE id=?", String.class, id(renewed))).isEqualTo(ShareTokens.hash(token(renewed)));
    }

    @Test void 다시_만들기도_만료를_고를_수_있고_틀리면_400이며_그때는_옛_링크가_그대로다() throws Exception {
        JsonNode first = create(false, false);
        LocalDateTime before = LocalDateTime.now(SEOUL);
        JsonNode renewed = body(ownerSend(post("/api/shares/{id}/renew", id(first)), "{\"expiresInDays\":30}").andExpect(status().isCreated()));
        assertThat(expiresIn(renewed, before)).isEqualTo(30);
        JsonNode second = create(false, false);
        ownerSend(post("/api/shares/{id}/renew", id(second)), "{\"expiresInDays\":5}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXPIRY"));
        open(token(second)).andExpect(status().isOk());
    }

    @Test void 이미_만료되거나_회수된_행도_다시_만들_수_있다() throws Exception {
        JsonNode expired = create(false, false);
        JsonNode revoked = create(false, false);
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(LocalDateTime.now(SEOUL).minusMinutes(1)), id(expired));
        ownerSend(delete("/api/shares/{id}", id(revoked)), null).andExpect(status().isNoContent());
        JsonNode fromExpired = body(ownerSend(post("/api/shares/{id}/renew", id(expired)), null).andExpect(status().isCreated()));
        JsonNode fromRevoked = body(ownerSend(post("/api/shares/{id}/renew", id(revoked)), null).andExpect(status().isCreated()));
        open(token(fromExpired)).andExpect(status().isOk());
        open(token(fromRevoked)).andExpect(status().isOk());
        // 다시 만든 옛 행은 만료됐어도 회수로 남는다(연장으로 되살아나지 않게)
        assertThat(db.queryForObject("SELECT revoked_at FROM share_link WHERE id=?", Timestamp.class, id(expired))).isNotNull();
    }

    @Test void 만료된_링크를_다시_만들면_옛_링크는_연장도_열기도_안_된다() throws Exception {
        JsonNode original = create(false, false);
        setExpiry(id(original), LocalDateTime.now(SEOUL).minusMinutes(1));
        JsonNode renewed = body(ownerSend(post("/api/shares/{id}/renew", id(original)), null).andExpect(status().isCreated()));
        ownerSend(post("/api/shares/{id}/extend", id(original)), "{\"days\":7}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_REVOKED"));
        open(token(original)).andExpect(status().isNotFound());
        open(token(renewed)).andExpect(status().isOk());
    }

    @Test void 열린_5개_중_하나를_다시_만드는_것은_SHARE_LIMIT이_아니다() throws Exception {
        JsonNode first = create(false, false);
        for (int i = 0; i < 4; i++) create(false, false);
        ownerSend(post("/api/shares"), shareBody(analysisId, 1, false, false, null)).andExpect(status().isConflict());
        JsonNode renewed = body(ownerSend(post("/api/shares/{id}/renew", id(first)), null).andExpect(status().isCreated()));
        open(token(renewed)).andExpect(status().isOk());
        assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=? AND revoked_at IS NULL AND expires_at > ?", a, Timestamp.valueOf(LocalDateTime.now(SEOUL)))).isEqualTo(5);
    }

    @Test void 열린_5개가_있을_때_회수된_행을_다시_만들면_409이고_아무것도_바뀌지_않는다() throws Exception {
        JsonNode closed = create(false, false);
        ownerSend(delete("/api/shares/{id}", id(closed)), null).andExpect(status().isNoContent());
        for (int i = 0; i < 5; i++) create(false, false);
        String before = fingerprint();
        ownerSend(post("/api/shares/{id}/renew", id(closed)), null).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_LIMIT"));
        assertThat(fingerprint()).isEqualTo(before);
    }

    @Test void 근거가_지워진_분석은_다시_만들기도_409이고_옛_링크를_회수하지_않는다() throws Exception {
        JsonNode first = create(false, false);
        db.update("DELETE FROM checkin WHERE experience_id=?", experience1);
        db.update("DELETE FROM experience_competency WHERE experience_id=?", experience1);
        db.update("DELETE FROM experience WHERE id=?", experience1);
        sqlSession.clearCache();
        ownerSend(post("/api/shares/{id}/renew", id(first)), null).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ANALYSIS_INVALIDATED"));
        assertThat(db.queryForObject("SELECT revoked_at FROM share_link WHERE id=?", Timestamp.class, id(first))).isNull();
        assertThat(count("SELECT COUNT(*) FROM share_link")).isEqualTo(1);
    }

    // ================= 복사·연장·가린 링크 (WT-07) =================

    LocalDateTime expiresAtOf(long share) {
        return db.queryForObject("SELECT expires_at FROM share_link WHERE id=?", Timestamp.class, share).toLocalDateTime();
    }

    void setExpiry(long share, LocalDateTime at) {
        db.update("UPDATE share_link SET expires_at=? WHERE id=?", Timestamp.valueOf(at), share);
    }

    @Test void 암호화한_토큰이_저장되고_원문은_DB_어디에도_없다() throws Exception {
        JsonNode created = create(false, false);
        String enc = db.queryForObject("SELECT token_enc FROM share_link WHERE id=?", String.class, id(created));
        assertThat(enc).startsWith("v1:").doesNotContain(token(created));
        assertThat(db.queryForList("SELECT * FROM share_link").toString()).doesNotContain(token(created));
        // 같은 설정으로 두 번 만들어도 암호문이 다르다(토큰마다 무작위 IV)
        JsonNode second = create(false, false);
        assertThat(db.queryForObject("SELECT token_enc FROM share_link WHERE id=?", String.class, id(second))).isNotEqualTo(enc);
    }

    @Test void 목록은_복사_가능_여부와_끝_4글자만_보이는_가린_링크를_준다() throws Exception {
        JsonNode open = create(false, false);
        JsonNode revoked = create(false, false);
        JsonNode legacy = create(false, false);
        ownerSend(delete("/api/shares/{id}", id(revoked)), null).andExpect(status().isNoContent());
        db.update("UPDATE share_link SET token_enc=NULL WHERE id=?", id(legacy));

        String text = read(OWNER_LOGIN, "/api/shares").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        // 최근 만든 순: legacy, revoked, open
        assertThat(JsonPath.<List<Boolean>>read(text, "$.content[*].copyable")).containsExactly(false, false, true);
        String tail = token(open).substring(39);
        assertThat(JsonPath.<String>read(text, "$.content[2].maskedLink")).isEqualTo("/shared/••••••••" + tail);
        assertThat(JsonPath.<Object>read(text, "$.content[0].maskedLink")).isNull();
        assertThat(JsonPath.<Object>read(text, "$.content[1].maskedLink")).isNull();
        assertThat(text).doesNotContain(token(open)).doesNotContain(token(open).substring(0, 39)).doesNotContain("v1:");
    }

    @Test void 복사용_주소는_주인에게_주소만_주고_캐시하지_않는다(CapturedOutput output) throws Exception {
        JsonNode created = create(false, false);
        String text = read(OWNER_LOGIN, "/api/shares/{id}/url", id(created)).andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsString();
        assertThat(keysOf(text, "$")).isEqualTo(new TreeSet<>(Set.of("id", "sharePath")));
        assertThat(JsonPath.<String>read(text, "$.sharePath")).isEqualTo("/shared/" + token(created));
        // 복사한 주소로 멘토가 연다
        open(token(created)).andExpect(status().isOk());
        assertThat(output.getAll()).doesNotContain(token(created));
    }

    @Test void 복사용_주소는_비로그인_401_남의_것_404_회수와_만료_409다() throws Exception {
        JsonNode created = create(false, false);
        mvc.perform(get("/api/shares/{id}/url", id(created))).andExpect(status().isUnauthorized());
        read("share-b", "/api/shares/{id}/url", id(created)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
        read(OWNER_LOGIN, "/api/shares/{id}/url", 999999).andExpect(status().isNotFound());

        JsonNode expired = create(false, false);
        setExpiry(id(expired), LocalDateTime.now(SEOUL).minusMinutes(1));
        read(OWNER_LOGIN, "/api/shares/{id}/url", id(expired)).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_NOT_OPEN"));
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        read(OWNER_LOGIN, "/api/shares/{id}/url", id(created)).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_NOT_OPEN"));
    }

    @Test void 예전_링크는_계속_열리고_연장되지만_복사는_409_SHARE_NOT_COPYABLE이다() throws Exception {
        JsonNode created = create(false, false);
        db.update("UPDATE share_link SET token_enc=NULL WHERE id=?", id(created));
        open(token(created)).andExpect(status().isOk());
        read(OWNER_LOGIN, "/api/shares/{id}/url", id(created)).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_NOT_COPYABLE"));
        LocalDateTime before = expiresAtOf(id(created));
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":1}").andExpect(status().isOk());
        assertThat(expiresAtOf(id(created))).isEqualTo(before.plusDays(1));
        open(token(created)).andExpect(status().isOk());
    }

    @Test void 고쳐지거나_다른_행에서_옮긴_암호문은_복사할_수_없다() throws Exception {
        JsonNode first = create(false, false);
        JsonNode second = create(false, false);
        // 다른 행의 암호문을 옮겨 붙이면 token_hash 를 묶은 인증이 깨진다
        String secondEnc = db.queryForObject("SELECT token_enc FROM share_link WHERE id=?", String.class, id(second));
        db.update("UPDATE share_link SET token_enc=? WHERE id=?", secondEnc, id(first));
        read(OWNER_LOGIN, "/api/shares/{id}/url", id(first)).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_NOT_COPYABLE"));
        // 값을 고쳐도 마찬가지다
        db.update("UPDATE share_link SET token_enc=? WHERE id=?", "v1:AAAA", id(second));
        read(OWNER_LOGIN, "/api/shares/{id}/url", id(second)).andExpect(status().isConflict());
        String list = read(OWNER_LOGIN, "/api/shares").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<Boolean>>read(list, "$.content[*].copyable")).containsExactly(false, false);
    }

    @Test void 다시_만든_링크도_복사할_수_있다() throws Exception {
        JsonNode renewed = body(ownerSend(post("/api/shares/{id}/renew", id(create(false, false))), null).andExpect(status().isCreated()));
        read(OWNER_LOGIN, "/api/shares/{id}/url", id(renewed)).andExpect(jsonPath("$.sharePath").value("/shared/" + token(renewed)));
    }

    @Test void 연장은_같은_링크의_만료를_늘리고_같은_주소가_계속_열린다() throws Exception {
        JsonNode created = create(false, false);
        LocalDateTime before = expiresAtOf(id(created));
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":7}").andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id(created))).andExpect(jsonPath("$.status").value("OPEN")).andExpect(jsonPath("$.expiresAt").isString());
        assertThat(expiresAtOf(id(created))).isEqualTo(before.plusDays(7));
        open(token(created)).andExpect(status().isOk());
        assertThat(count("SELECT COUNT(*) FROM share_link")).isEqualTo(1);
    }

    @Test void 만료된_링크도_연장하면_지금부터_같은_주소로_다시_열린다() throws Exception {
        JsonNode created = create(false, false);
        setExpiry(id(created), LocalDateTime.now(SEOUL).minusDays(3));
        open(token(created)).andExpect(status().isGone());
        LocalDateTime before = LocalDateTime.now(SEOUL);
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":1}").andExpect(status().isOk());
        assertThat(Duration.between(before, expiresAtOf(id(created))).toHours()).isBetween(23L, 24L);
        open(token(created)).andExpect(status().isOk());
        assertThat(JsonPath.<String>read(read(OWNER_LOGIN, "/api/shares").andReturn().getResponse().getContentAsString(), "$.content[0].status")).isEqualTo("OPEN");
    }

    @Test void 회수한_링크는_연장할_수_없다_409_SHARE_REVOKED() throws Exception {
        JsonNode created = create(false, false);
        ownerSend(delete("/api/shares/{id}", id(created)), null).andExpect(status().isNoContent());
        LocalDateTime before = expiresAtOf(id(created));
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":7}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_REVOKED"));
        assertThat(expiresAtOf(id(created))).isEqualTo(before);
        open(token(created)).andExpect(status().isNotFound());
    }

    @Test void 연장은_지금부터_90일을_넘지_못하고_이미_최대면_409_EXTEND_LIMIT이다() throws Exception {
        JsonNode created = createShare(OWNER_LOGIN, analysisId, 1, false, false, 30);
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":30}").andExpect(status().isOk());
        // 30 + 30 = 60일: 한 번 더 30일을 늘리면 90일 한도에 맞춰 잘린다
        LocalDateTime before = LocalDateTime.now(SEOUL);
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":30}").andExpect(status().isOk());
        long days = Duration.between(before, expiresAtOf(id(created))).toHours() / 24;
        assertThat(days).isBetween(89L, 90L);
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":1}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EXTEND_LIMIT"));
    }

    @Test void 연장_값이_틀리면_400이고_남의_링크는_404이며_비로그인은_401이고_CSRF가_없으면_403이다() throws Exception {
        JsonNode created = create(false, false);
        LocalDateTime before = expiresAtOf(id(created));
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{\"days\":5}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_EXPIRY"));
        ownerSend(post("/api/shares/{id}/extend", id(created)), "{}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        send("share-b", post("/api/shares/{id}/extend", id(created)), "{\"days\":7}").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SHARE_NOT_FOUND"));
        ownerSend(post("/api/shares/{id}/extend", 999999), "{\"days\":7}").andExpect(status().isNotFound());
        mvc.perform(post("/api/shares/{id}/extend", id(created)).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content("{\"days\":7}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/shares/{id}/extend", id(created)).with(user(OWNER_LOGIN)).contentType(MediaType.APPLICATION_JSON).content("{\"days\":7}"))
                .andExpect(status().isForbidden());
        assertThat(expiresAtOf(id(created))).isEqualTo(before);
    }

    @Test void 열린_5개가_있을_때_만료된_링크를_연장해_다시_열면_409_SHARE_LIMIT이다() throws Exception {
        JsonNode expired = create(false, false);
        setExpiry(id(expired), LocalDateTime.now(SEOUL).minusMinutes(1));
        for (int i = 0; i < 5; i++) create(false, false);
        ownerSend(post("/api/shares/{id}/extend", id(expired)), "{\"days\":7}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SHARE_LIMIT"));
        // 이미 열린 링크의 연장은 한도에 걸리지 않는다
        long open = db.queryForObject("SELECT MIN(id) FROM share_link WHERE owner_id=? AND expires_at > ?", Long.class, a, Timestamp.valueOf(LocalDateTime.now(SEOUL)));
        ownerSend(post("/api/shares/{id}/extend", open), "{\"days\":1}").andExpect(status().isOk());
    }

    // ---- 도우미 ----

    long count(String sql, Object... args) {
        return db.queryForObject(sql, Long.class, args);
    }

}
