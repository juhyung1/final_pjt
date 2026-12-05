package com.ssafy.jobslab.domain.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * JL19 지원 상태 API (WD-04): 저장(PUT upsert)·조회·삭제·상태별 목록, 값 검사 표, 없는 공고 404, 남의 데이터가 보이지 않는 것,
 * 탈퇴 회원 401. 실제 커밋을 겹치는 동시 PUT·탈퇴·공고 삭제는 ApplicationConcurrencyTest, 잠금 순서와 서울 날짜는 ApplicationServiceTest 에 있다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class ApplicationApiTest {

    static final String ME = "app-me-login";
    static final String OTHER = "app-other-login";
    static final Set<String> ITEM_KEYS = new TreeSet<>(Set.of("id", "postingId", "title", "company", "expiresAt", "expired", "status", "memo", "appliedAt", "updatedAt"));
    static final List<String> STATUSES = List.of("PLANNED", "APPLIED", "INTERVIEW", "OFFER", "REJECTED");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;

    long me, other, p1, p2, p3;

    // ---- 도우미 ----

    // FollowApiTest·GithubLinkApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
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

    ResultActions save(String login, long posting, String body) throws Exception {
        return send(login, put("/api/postings/{id}/application", posting), body);
    }

    ResultActions read(String login, String path, Object... vars) throws Exception {
        return mvc.perform(get(path, vars).with(user(login)));
    }

    JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    static String req(String status, String memo, String appliedAt) {
        return "{\"status\":" + quote(status) + (memo == null ? "" : ",\"memo\":" + quote(memo)) + (appliedAt == null ? "" : ",\"appliedAt\":" + quote(appliedAt)) + "}";
    }

    static String quote(String s) { return s == null ? "null" : "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\""; }

    /** 목록 응답의 content 에서 칸 하나를 순서대로 읽는다. */
    List<String> column(ResultActions result, String field) throws Exception {
        List<String> values = new ArrayList<>();
        for (JsonNode item : body(result).get("content")) values.add(item.get(field).asString());
        return values;
    }

    long newUser(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "이름", nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long newPosting(String title, String expiresAt) {
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at) VALUES ('TEST',?,'테스트회사',1,'ANY',?)", title, expiresAt);
        return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
    }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    int rows(long user) { return count("SELECT COUNT(*) FROM application WHERE user_id=?", user); }

    Set<String> keysOf(JsonNode node) {
        Set<String> keys = new TreeSet<>();
        node.propertyNames().forEach(keys::add);
        return keys;
    }

    @BeforeEach void data() {
        me = newUser(ME, "내닉");
        other = newUser(OTHER, "남닉");
        p1 = newPosting("백엔드 신입", "2099-12-31");
        p2 = newPosting("데이터 분석가", "2020-01-01");
        p3 = newPosting("상시 채용", null);
    }

    // ================= 저장(PUT) =================

    @Test void 처음_저장하면_201과_Location을_주고_키는_정해진_열_개뿐이다() throws Exception {
        ResultActions result = save(ME, p1, req("PLANNED", "서류 준비", null)).andExpect(status().isCreated())
                .andExpect(header().string("Location", "/api/postings/" + p1 + "/application"));
        JsonNode item = body(result);
        assertThat(keysOf(item)).isEqualTo(ITEM_KEYS);
        assertThat(item.get("postingId").asLong()).isEqualTo(p1);
        assertThat(item.get("title").asString()).isEqualTo("백엔드 신입");
        assertThat(item.get("company").asString()).isEqualTo("테스트회사");
        assertThat(item.get("status").asString()).isEqualTo("PLANNED");
        assertThat(item.get("memo").asString()).isEqualTo("서류 준비");
        assertThat(item.get("appliedAt").isNull()).isTrue();
        assertThat(rows(me)).isEqualTo(1);
        // 응답에 회원 id 가 없다
        assertThat(item.has("userId")).isFalse();
    }

    @Test void 다섯_상태를_모두_저장할_수_있고_다시_저장하면_200으로_바뀐다() throws Exception {
        boolean first = true;
        for (String s : STATUSES) {
            save(ME, p1, req(s, null, null)).andExpect(first ? status().isCreated() : status().isOk()).andExpect(jsonPath("$.status").value(s));
            first = false;
        }
        assertThat(rows(me)).isEqualTo(1);
        read(ME, "/api/postings/{id}/application", p1).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"));
    }

    @Test void 같은_내용으로_두_번_저장해도_결과와_행_수가_같다() throws Exception {
        String request = req("APPLIED", "메모", "2026-12-01");
        JsonNode first = body(save(ME, p1, request).andExpect(status().isCreated()));
        JsonNode second = body(save(ME, p1, request).andExpect(status().isOk()));
        assertThat(second.get("id")).isEqualTo(first.get("id"));
        for (String key : List.of("postingId", "status", "memo", "appliedAt", "title")) assertThat(second.get(key)).as(key).isEqualTo(first.get(key));
        assertThat(rows(me)).isEqualTo(1);
    }

    @Test void 저장은_통째로_바꾼다_안_보낸_메모와_지원일은_비워진다() throws Exception {
        save(ME, p1, req("APPLIED", "처음 메모", "2026-12-01")).andExpect(status().isCreated());
        save(ME, p1, req("INTERVIEW", null, null)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INTERVIEW")).andExpect(jsonPath("$.memo").doesNotExist()).andExpect(jsonPath("$.appliedAt").doesNotExist());
        assertThat(db.queryForObject("SELECT memo FROM application WHERE user_id=?", String.class, me)).isNull();
        assertThat(db.queryForObject("SELECT applied_at FROM application WHERE user_id=?", java.sql.Timestamp.class, me)).isNull();
    }

    @Test void 메모는_앞뒤_공백을_지우고_비어_있으면_null로_저장한다() throws Exception {
        save(ME, p1, req("APPLIED", "  공백 메모 \n", null)).andExpect(jsonPath("$.memo").value("공백 메모"));
        save(ME, p1, req("APPLIED", "   ", null)).andExpect(jsonPath("$.memo").doesNotExist());
        assertThat(db.queryForObject("SELECT memo FROM application WHERE user_id=?", String.class, me)).isNull();
    }

    @Test void 지원일은_날짜로_받아_날짜로_돌려주고_빈_문자열은_없음이다() throws Exception {
        save(ME, p1, req("APPLIED", null, "2026-12-01")).andExpect(jsonPath("$.appliedAt").value("2026-12-01"));
        read(ME, "/api/postings/{id}/application", p1).andExpect(jsonPath("$.appliedAt").value("2026-12-01"));
        save(ME, p1, req("APPLIED", null, "")).andExpect(jsonPath("$.appliedAt").doesNotExist());
    }

    @Test void 메모는_500자까지_저장되고_글자_수는_그대로다() throws Exception {
        String max = "가".repeat(500);
        save(ME, p1, req("PLANNED", max, null)).andExpect(status().isCreated()).andExpect(jsonPath("$.memo").value(max));
    }

    /** 값 검사 표: 한 줄이 한 규칙이다. 400 이면 DB 에 행이 생기지 않는다. */
    static Stream<Arguments> invalidBodies() {
        return Stream.of(
                Arguments.of("상태 없음", "{}", "INVALID_STATUS"),
                Arguments.of("상태 null", "{\"status\":null}", "INVALID_STATUS"),
                Arguments.of("상태 빈 문자열", req("", null, null), "INVALID_STATUS"),
                Arguments.of("상태 공백", req(" ", null, null), "INVALID_STATUS"),
                Arguments.of("모르는 상태", req("HIRED", null, null), "INVALID_STATUS"),
                Arguments.of("소문자 상태", req("applied", null, null), "INVALID_STATUS"),
                Arguments.of("앞뒤 공백 상태", req(" APPLIED", null, null), "INVALID_STATUS"),
                Arguments.of("메모 501자", req("APPLIED", "가".repeat(501), null), "VALIDATION_FAILED"),
                Arguments.of("지원일 월 오류", req("APPLIED", null, "2026-13-01"), "INVALID_APPLIED_AT"),
                Arguments.of("지원일 없는 날짜", req("APPLIED", null, "2026-02-30"), "INVALID_APPLIED_AT"),
                Arguments.of("지원일 구분자 없음", req("APPLIED", null, "20261201"), "INVALID_APPLIED_AT"),
                Arguments.of("지원일 글자", req("APPLIED", null, "어제"), "INVALID_APPLIED_AT"),
                Arguments.of("지원일 일시", req("APPLIED", null, "2026-12-01T10:00:00"), "INVALID_APPLIED_AT"),
                Arguments.of("지원일 2000년 전", req("APPLIED", null, "1999-12-31"), "INVALID_APPLIED_AT"),
                Arguments.of("지원일 2100년 뒤", req("APPLIED", null, "2101-01-01"), "INVALID_APPLIED_AT"),
                Arguments.of("지원 예정에는 지원일 없음", req("PLANNED", null, "2026-12-01"), "INVALID_APPLIED_AT"));
    }

    @ParameterizedTest(name = "[{index}] {0} → 400 {2}")
    @MethodSource("invalidBodies")
    void 잘못된_값은_400이고_저장되지_않는다(String name, String request, String code) throws Exception {
        save(ME, p1, request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(code));
        assertThat(rows(me)).isZero();
    }

    @Test void 메모가_501자이면_fieldErrors에_memo가_있다() throws Exception {
        save(ME, p1, req("APPLIED", "가".repeat(501), null)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[0].field").value("memo"));
    }

    @ParameterizedTest(name = "[{index}] 읽을 수 없는 본문 {0} → 400 BAD_REQUEST")
    @ValueSource(strings = { "not json", "[]", "{\"status\":{\"a\":1}}", "{\"status\":[\"APPLIED\"]}", "{\"status\":\"APPLIED\",\"memo\":{\"a\":1}}" })
    void 읽을_수_없는_본문은_400이다(String request) throws Exception {
        save(ME, p1, request).andExpect(status().isBadRequest());
        assertThat(rows(me)).isZero();
    }

    @Test void 잘못된_값은_기존_행을_바꾸지_않는다() throws Exception {
        save(ME, p1, req("APPLIED", "그대로", "2026-12-01")).andExpect(status().isCreated());
        save(ME, p1, req("HIRED", "바뀜", null)).andExpect(status().isBadRequest());
        read(ME, "/api/postings/{id}/application", p1).andExpect(jsonPath("$.status").value("APPLIED")).andExpect(jsonPath("$.memo").value("그대로"));
    }

    @Test void 없는_공고는_404_POSTING_NOT_FOUND이고_행이_생기지_않는다() throws Exception {
        save(ME, 999_999L, req("APPLIED", null, null)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
        assertThat(rows(me)).isZero();
    }

    @Test void 지워진_공고도_404이고_행이_생기지_않는다() throws Exception {
        long gone = newPosting("곧 사라질 공고", null);
        db.update("DELETE FROM job_posting WHERE id=?", gone);
        save(ME, gone, req("APPLIED", null, null)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
        assertThat(count("SELECT COUNT(*) FROM application WHERE posting_id=?", gone)).isZero();
    }

    @Test void 공고_번호가_숫자가_아니면_이_API의_경로가_아니다() throws Exception {
        save(ME, 1L, req("APPLIED", null, null)); // 대조: 숫자 경로는 처리된다
        mvc.perform(put("/api/postings/abc/application").with(user(ME)).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(req("APPLIED", null, null)))
                .andExpect(status().is4xxClientError());
    }

    // ================= 조회(GET) =================

    @Test void 저장한_뒤_조회하면_같은_내용이고_공고_요약과_마감_여부가_있다() throws Exception {
        save(ME, p1, req("OFFER", "축하", "2026-12-02")).andExpect(status().isCreated());
        JsonNode item = body(read(ME, "/api/postings/{id}/application", p1).andExpect(status().isOk()));
        assertThat(keysOf(item)).isEqualTo(ITEM_KEYS);
        assertThat(item.get("status").asString()).isEqualTo("OFFER");
        assertThat(item.get("expiresAt").asString()).isEqualTo("2099-12-31");
        assertThat(item.get("expired").asBoolean()).isFalse();
        assertThat(item.get("updatedAt").asString()).isNotBlank();
    }

    @Test void 마감일이_지났으면_expired_true_없으면_false() throws Exception {
        save(ME, p2, req("PLANNED", null, null));
        save(ME, p3, req("PLANNED", null, null));
        read(ME, "/api/postings/{id}/application", p2).andExpect(jsonPath("$.expired").value(true));
        read(ME, "/api/postings/{id}/application", p3).andExpect(jsonPath("$.expired").value(false)).andExpect(jsonPath("$.expiresAt").doesNotExist());
    }

    @Test void 남긴_적_없으면_404_APPLICATION_NOT_FOUND이고_없는_공고는_404_POSTING_NOT_FOUND() throws Exception {
        read(ME, "/api/postings/{id}/application", p1).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        read(ME, "/api/postings/{id}/application", 999_999L).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
    }

    @Test void 공고_제목은_저장_때의_복사본이_아니라_지금_공고_값이다() throws Exception {
        save(ME, p1, req("APPLIED", null, null));
        db.update("UPDATE job_posting SET title='바뀐 제목' WHERE id=?", p1);
        read(ME, "/api/postings/{id}/application", p1).andExpect(jsonPath("$.title").value("바뀐 제목"));
    }

    // ================= 삭제(DELETE) =================

    @Test void 삭제는_204이고_다시_삭제해도_204이다() throws Exception {
        save(ME, p1, req("APPLIED", null, null));
        send(ME, delete("/api/postings/{id}/application", p1), null).andExpect(status().isNoContent());
        assertThat(rows(me)).isZero();
        read(ME, "/api/postings/{id}/application", p1).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        send(ME, delete("/api/postings/{id}/application", p1), null).andExpect(status().isNoContent());
        send(ME, delete("/api/postings/{id}/application", 999_999L), null).andExpect(status().isNoContent());
    }

    @Test void 지운_뒤_다시_저장하면_새로_만들어진다() throws Exception {
        save(ME, p1, req("APPLIED", "처음", null)).andExpect(status().isCreated());
        send(ME, delete("/api/postings/{id}/application", p1), null).andExpect(status().isNoContent());
        save(ME, p1, req("PLANNED", null, null)).andExpect(status().isCreated()).andExpect(jsonPath("$.memo").doesNotExist());
    }

    // ================= 남의 것 =================

    @Test void 남의_지원_상태는_조회되지_않고_지워지지도_바뀌지도_않는다() throws Exception {
        save(OTHER, p1, req("INTERVIEW", "남의 비밀 메모", "2026-12-01")).andExpect(status().isCreated());
        // 나는 이 공고에 남긴 적이 없으니 404 이고 남의 메모는 본문에 없다
        String missing = read(ME, "/api/postings/{id}/application", p1).andExpect(status().isNotFound()).andReturn().getResponse().getContentAsString();
        assertThat(missing).doesNotContain("남의 비밀 메모");
        // 내 삭제는 남의 행을 지우지 않는다
        send(ME, delete("/api/postings/{id}/application", p1), null).andExpect(status().isNoContent());
        assertThat(rows(other)).isEqualTo(1);
        // 내 저장은 내 행만 만든다
        save(ME, p1, req("PLANNED", null, null)).andExpect(status().isCreated());
        assertThat(count("SELECT COUNT(*) FROM application WHERE posting_id=?", p1)).isEqualTo(2);
        read(OTHER, "/api/postings/{id}/application", p1).andExpect(jsonPath("$.status").value("INTERVIEW")).andExpect(jsonPath("$.memo").value("남의 비밀 메모"));
        read(ME, "/api/postings/{id}/application", p1).andExpect(jsonPath("$.status").value("PLANNED"));
    }

    // ================= 목록 =================

    @Test void 목록은_수정이_최근인_순서이고_같은_시각이면_나중에_만든_것이_먼저다() throws Exception {
        long a = body(save(ME, p1, req("PLANNED", null, null))).get("id").asLong();
        long b = body(save(ME, p2, req("APPLIED", null, null))).get("id").asLong();
        long c = body(save(ME, p3, req("OFFER", null, null))).get("id").asLong();
        db.update("UPDATE application SET updated_at='2020-03-01 10:00:00' WHERE id=?", a);
        db.update("UPDATE application SET updated_at='2020-01-01 10:00:00' WHERE id=?", b);
        db.update("UPDATE application SET updated_at='2020-03-01 10:00:00' WHERE id=?", c);
        // a 와 c 는 같은 시각이라 id 가 큰 c 가 먼저, 그다음 a, 가장 오래된 b
        assertThat(column(read(ME, "/api/applications").andExpect(status().isOk()), "id")).containsExactly(String.valueOf(c), String.valueOf(a), String.valueOf(b));
        // 오래된 b 를 다시 저장하면 맨 앞으로 온다
        save(ME, p2, req("INTERVIEW", "면접 잡힘", null)).andExpect(status().isOk());
        read(ME, "/api/applications").andExpect(jsonPath("$.content[0].id").value((int) b)).andExpect(jsonPath("$.content[0].status").value("INTERVIEW"));
    }

    @Test void 목록은_상태별로_거르고_전체_수를_준다() throws Exception {
        save(ME, p1, req("APPLIED", null, null));
        save(ME, p2, req("APPLIED", null, null));
        save(ME, p3, req("REJECTED", null, null));
        read(ME, "/api/applications").andExpect(jsonPath("$.totalElements").value(3));
        assertThat(column(read(ME, "/api/applications?status=APPLIED").andExpect(jsonPath("$.totalElements").value(2)), "status")).containsExactly("APPLIED", "APPLIED");
        read(ME, "/api/applications?status=REJECTED").andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].postingId").value((int) p3));
        read(ME, "/api/applications?status=OFFER").andExpect(jsonPath("$.totalElements").value(0)).andExpect(jsonPath("$.content").isEmpty());
        // 빈 status 는 거르지 않는 것과 같다
        read(ME, "/api/applications?status=").andExpect(jsonPath("$.totalElements").value(3));
    }

    @Test void 목록은_쪽으로_나누고_항목은_정해진_키뿐이다() throws Exception {
        List<Long> postings = new ArrayList<>();
        for (int i = 0; i < 5; i++) postings.add(newPosting("공고 " + i, null));
        for (int i = 0; i < 5; i++) {
            long id = body(save(ME, postings.get(i), req("PLANNED", null, null))).get("id").asLong();
            db.update("UPDATE application SET updated_at=? WHERE id=?", "2020-01-0" + (i + 1) + " 10:00:00", id);
        }
        JsonNode firstPage = body(read(ME, "/api/applications?page=0&size=2").andExpect(status().isOk()).andExpect(jsonPath("$.page").value(0)).andExpect(jsonPath("$.size").value(2)).andExpect(jsonPath("$.totalElements").value(5)));
        assertThat(firstPage.get("content")).hasSize(2);
        assertThat(keysOf(firstPage.get("content").get(0))).isEqualTo(ITEM_KEYS);
        assertThat(firstPage.get("content").get(0).get("postingId").asLong()).isEqualTo(postings.get(4));
        read(ME, "/api/applications?page=2&size=2").andExpect(jsonPath("$.content.length()").value(1)).andExpect(jsonPath("$.content[0].postingId").value(postings.get(0).intValue()));
        read(ME, "/api/applications?page=3&size=2").andExpect(jsonPath("$.content").isEmpty()).andExpect(jsonPath("$.totalElements").value(5));
    }

    @ParameterizedTest(name = "[{index}] {0} → 400 {1}")
    @ValueSource(strings = { "page=-1", "size=0", "size=51", "page=2147483647&size=2" })
    void 쪽_값이_범위_밖이면_400_INVALID_PAGE(String query) throws Exception {
        read(ME, "/api/applications?" + query).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
    }

    @ParameterizedTest(name = "[{index}] status={0} → 400 INVALID_STATUS")
    @ValueSource(strings = { "HIRED", "applied", "APPLIED,OFFER", "PLANNED%20" })
    void 모르는_상태로_거르면_400_INVALID_STATUS(String value) throws Exception {
        read(ME, "/api/applications?status=" + value).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_STATUS"));
    }

    @Test void 쪽_오류가_상태_오류보다_먼저이고_size_50은_받는다() throws Exception {
        read(ME, "/api/applications?status=HIRED&size=0").andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        read(ME, "/api/applications?size=50").andExpect(status().isOk());
    }

    @Test void 남의_지원_상태는_내_목록과_전체_수에_섞이지_않는다() throws Exception {
        save(OTHER, p1, req("APPLIED", "남의 메모", null));
        save(OTHER, p2, req("OFFER", null, null));
        save(ME, p3, req("APPLIED", null, null));
        String list = read(ME, "/api/applications").andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1)).andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain("남의 메모");
        read(ME, "/api/applications?status=OFFER").andExpect(jsonPath("$.totalElements").value(0));
        read(OTHER, "/api/applications").andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test void 목록의_마감_여부와_공고_요약() throws Exception {
        save(ME, p1, req("PLANNED", null, null));
        save(ME, p2, req("PLANNED", null, null));
        JsonNode list = body(read(ME, "/api/applications").andExpect(status().isOk()));
        for (JsonNode item : list.get("content")) {
            long posting = item.get("postingId").asLong();
            assertThat(item.get("expired").asBoolean()).as("공고 " + posting).isEqualTo(posting == p2);
            assertThat(item.get("title").asString()).isNotBlank();
        }
    }

    // ================= 로그인·탈퇴 =================

    @Test void 비로그인은_모든_요청이_401이다() throws Exception {
        mvc.perform(get("/api/postings/{id}/application", p1)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/applications")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/postings/{id}/application", p1).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(req("APPLIED", null, null))).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/postings/{id}/application", p1).with(this::realCsrf)).andExpect(status().isUnauthorized());
        assertThat(count("SELECT COUNT(*) FROM application")).isZero();
    }

    @Test void 탈퇴한_회원은_모든_요청이_401이고_행이_생기지_않는다() throws Exception {
        db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", me);
        save(ME, p1, req("APPLIED", null, null)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        read(ME, "/api/postings/{id}/application", p1).andExpect(status().isUnauthorized());
        read(ME, "/api/applications").andExpect(status().isUnauthorized());
        send(ME, delete("/api/postings/{id}/application", p1), null).andExpect(status().isUnauthorized());
        assertThat(rows(me)).isZero();
    }

    @Test void CSRF_토큰이_없으면_저장과_삭제는_403이다() throws Exception {
        mvc.perform(put("/api/postings/{id}/application", p1).with(user(ME)).contentType(MediaType.APPLICATION_JSON).content(req("APPLIED", null, null))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/postings/{id}/application", p1).with(user(ME))).andExpect(status().isForbidden());
        assertThat(rows(me)).isZero();
    }

}
