package com.ssafy.jobslab.domain.schedule;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalDateTime;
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

import com.ssafy.jobslab.domain.schedule.mapper.ScheduleMapper;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * JL20 내 일정 API (WD-05): 만들기·바꾸기·지우기·날짜 범위 목록, 값 검사 표, 공고 연결, 남의 일정이 보이거나 바뀌지 않는 것,
 * 개수 한도, 탈퇴 회원 401, 공고 삭제 보호(409 POSTING_IN_USE). 실제 커밋을 겹치는 동시 요청·탈퇴는 ScheduleConcurrencyTest,
 * 잠금 순서는 ScheduleServiceTest 에 있다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class ScheduleApiTest {

    static final String ME = "sch-me-login";
    static final String OTHER = "sch-other-login";
    static final Set<String> ITEM_KEYS = new TreeSet<>(Set.of("id", "type", "title", "scheduleDate", "scheduleTime", "memo", "postingId", "postingTitle", "company"));
    static final List<String> TYPES = List.of("DEADLINE", "INTERVIEW", "ETC");
    static final String RANGE = "/api/schedules?from=2026-12-01&to=2026-12-31";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ScheduleMapper mapper;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;

    long me, other, p1, p2;

    // ---- 도우미 ----

    // FollowApiTest·ApplicationApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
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

    ResultActions create(String login, String body) throws Exception { return send(login, post("/api/schedules"), body); }

    ResultActions change(String login, long id, String body) throws Exception { return send(login, patch("/api/schedules/{id}", id), body); }

    ResultActions remove(String login, long id) throws Exception { return send(login, delete("/api/schedules/{id}", id), null); }

    ResultActions read(String login, String path) throws Exception { return mvc.perform(get(path).with(user(login))); }

    JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    /** 필수 칸 셋은 늘 넣는다. 시각·메모·공고는 null 이면 키를 빼서 "안 보냄"을 만든다. */
    static String req(String type, String title, String date, String time, String memo, Long postingId) {
        StringBuilder sb = new StringBuilder("{\"type\":").append(quote(type)).append(",\"title\":").append(quote(title)).append(",\"scheduleDate\":").append(quote(date));
        if (time != null) sb.append(",\"scheduleTime\":").append(quote(time));
        if (memo != null) sb.append(",\"memo\":").append(quote(memo));
        if (postingId != null) sb.append(",\"postingId\":").append(postingId);
        return sb.append('}').toString();
    }

    static String basic(String title, String date) { return req("ETC", title, date, null, null, null); }

    static String quote(String s) { return s == null ? "null" : "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\""; }

    List<String> titles(ResultActions result) throws Exception {
        List<String> values = new ArrayList<>();
        for (JsonNode item : body(result).get("items")) values.add(item.get("title").asString());
        return values;
    }

    long newUser(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "이름", nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long newPosting(String title) {
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition) VALUES ('TEST',?,'테스트회사',1,'ANY')", title);
        return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
    }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    int rows(long user) { return count("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", user); }

    /** 직접 넣는 행(한도·정렬 확인용). */
    long insertRow(long user, String title, String date, String time) {
        db.update("INSERT INTO user_schedule(user_id,type,title,schedule_date,schedule_time) VALUES (?,'ETC',?,?,?)", user, title, date, time);
        return db.queryForObject("SELECT MAX(id) FROM user_schedule", Long.class);
    }

    Set<String> keysOf(JsonNode node) {
        Set<String> keys = new TreeSet<>();
        node.propertyNames().forEach(keys::add);
        return keys;
    }

    @BeforeEach void data() {
        me = newUser(ME, "내닉");
        other = newUser(OTHER, "남닉");
        p1 = newPosting("백엔드 신입");
        p2 = newPosting("데이터 분석가");
    }

    // ================= 만들기(POST) =================

    @Test void 만들면_201과_정해진_키_아홉_개를_준다() throws Exception {
        JsonNode item = body(create(ME, req("INTERVIEW", "1차 면접", "2026-12-10", "14:30", "화상", p1)).andExpect(status().isCreated()));
        assertThat(keysOf(item)).isEqualTo(ITEM_KEYS);
        assertThat(item.get("id").asLong()).isPositive();
        assertThat(item.get("type").asString()).isEqualTo("INTERVIEW");
        assertThat(item.get("title").asString()).isEqualTo("1차 면접");
        assertThat(item.get("scheduleDate").asString()).isEqualTo("2026-12-10");
        assertThat(item.get("scheduleTime").asString()).isEqualTo("14:30");
        assertThat(item.get("memo").asString()).isEqualTo("화상");
        assertThat(item.get("postingId").asLong()).isEqualTo(p1);
        assertThat(item.get("postingTitle").asString()).isEqualTo("백엔드 신입");
        assertThat(item.get("company").asString()).isEqualTo("테스트회사");
        assertThat(rows(me)).isEqualTo(1);
        // 응답에 회원 id 가 없다
        assertThat(item.has("userId")).isFalse();
    }

    @Test void 시각_메모_공고는_선택이고_없으면_null이다() throws Exception {
        JsonNode item = body(create(ME, basic("그냥 일정", "2026-12-10")).andExpect(status().isCreated()));
        assertThat(keysOf(item)).isEqualTo(ITEM_KEYS);
        for (String key : List.of("scheduleTime", "memo", "postingId", "postingTitle", "company")) assertThat(item.get(key).isNull()).as(key).isTrue();
        assertThat(db.queryForObject("SELECT schedule_time FROM user_schedule WHERE user_id=?", java.sql.Time.class, me)).isNull();
        assertThat(db.queryForObject("SELECT posting_id FROM user_schedule WHERE user_id=?", Long.class, me)).isNull();
    }

    @Test void 세_종류를_모두_저장할_수_있다() throws Exception {
        for (String type : TYPES) create(ME, req(type, type + " 일정", "2026-12-10", null, null, null)).andExpect(status().isCreated()).andExpect(jsonPath("$.type").value(type));
        assertThat(rows(me)).isEqualTo(3);
    }

    @Test void 제목과_메모는_앞뒤_공백을_지우고_메모가_비면_null이다() throws Exception {
        create(ME, req("ETC", "  공백 제목 \n", "2026-12-10", null, "  공백 메모 ", null)).andExpect(jsonPath("$.title").value("공백 제목")).andExpect(jsonPath("$.memo").value("공백 메모"));
        create(ME, req("ETC", "메모 없음", "2026-12-10", null, "   ", null)).andExpect(jsonPath("$.memo").doesNotExist());
        assertThat(count("SELECT COUNT(*) FROM user_schedule WHERE user_id=? AND memo IS NULL", me)).isEqualTo(1);
    }

    @Test void 제목_100자_메모_500자는_저장되고_글자_수는_그대로다() throws Exception {
        String title = "가".repeat(100), memo = "나".repeat(500);
        create(ME, req("ETC", title, "2026-12-10", null, memo, null)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value(title)).andExpect(jsonPath("$.memo").value(memo));
    }

    @Test void 시각은_HH_mm으로_저장하고_같은_모양으로_돌려준다() throws Exception {
        create(ME, req("ETC", "새벽", "2026-12-10", "00:00", null, null)).andExpect(jsonPath("$.scheduleTime").value("00:00"));
        create(ME, req("ETC", "밤", "2026-12-10", "23:59", null, null)).andExpect(jsonPath("$.scheduleTime").value("23:59"));
        create(ME, req("ETC", "빈 시각", "2026-12-10", "", null, null)).andExpect(jsonPath("$.scheduleTime").doesNotExist());
        assertThat(db.queryForObject("SELECT schedule_time FROM user_schedule WHERE title='밤'", java.sql.Time.class).toString()).isEqualTo("23:59:00");
    }

    /** 값 검사 표: 한 줄이 한 규칙이다. 400 이면 DB 에 행이 생기지 않는다. */
    static Stream<Arguments> invalidBodies() {
        return Stream.of(
                Arguments.of("종류 없음", "{\"title\":\"t\",\"scheduleDate\":\"2026-12-10\"}", "INVALID_SCHEDULE_TYPE"),
                Arguments.of("종류 null", "{\"type\":null,\"title\":\"t\",\"scheduleDate\":\"2026-12-10\"}", "INVALID_SCHEDULE_TYPE"),
                Arguments.of("종류 빈 문자열", req("", "t", "2026-12-10", null, null, null), "INVALID_SCHEDULE_TYPE"),
                Arguments.of("모르는 종류", req("MEETING", "t", "2026-12-10", null, null, null), "INVALID_SCHEDULE_TYPE"),
                Arguments.of("소문자 종류", req("etc", "t", "2026-12-10", null, null, null), "INVALID_SCHEDULE_TYPE"),
                Arguments.of("앞뒤 공백 종류", req(" ETC", "t", "2026-12-10", null, null, null), "INVALID_SCHEDULE_TYPE"),
                Arguments.of("날짜 없음", "{\"type\":\"ETC\",\"title\":\"t\"}", "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 빈 문자열", req("ETC", "t", "", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 월 오류", req("ETC", "t", "2026-13-01", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 없는 날", req("ETC", "t", "2026-02-30", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 구분자 없음", req("ETC", "t", "20261210", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 글자", req("ETC", "t", "내일", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 일시", req("ETC", "t", "2026-12-10T10:00:00", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 2000년 전", req("ETC", "t", "1999-12-31", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("날짜 2100년 뒤", req("ETC", "t", "2101-01-01", null, null, null), "INVALID_SCHEDULE_DATE"),
                Arguments.of("시각 25시", req("ETC", "t", "2026-12-10", "25:00", null, null), "INVALID_SCHEDULE_TIME"),
                Arguments.of("시각 24시", req("ETC", "t", "2026-12-10", "24:00", null, null), "INVALID_SCHEDULE_TIME"),
                Arguments.of("시각 60분", req("ETC", "t", "2026-12-10", "09:60", null, null), "INVALID_SCHEDULE_TIME"),
                Arguments.of("시각 한 자리 시", req("ETC", "t", "2026-12-10", "9:30", null, null), "INVALID_SCHEDULE_TIME"),
                Arguments.of("시각 초 포함", req("ETC", "t", "2026-12-10", "09:30:00", null, null), "INVALID_SCHEDULE_TIME"),
                Arguments.of("시각 글자", req("ETC", "t", "2026-12-10", "오후 3시", null, null), "INVALID_SCHEDULE_TIME"),
                Arguments.of("제목 없음", "{\"type\":\"ETC\",\"scheduleDate\":\"2026-12-10\"}", "VALIDATION_FAILED"),
                Arguments.of("제목 null", "{\"type\":\"ETC\",\"title\":null,\"scheduleDate\":\"2026-12-10\"}", "VALIDATION_FAILED"),
                Arguments.of("제목 빈 문자열", req("ETC", "", "2026-12-10", null, null, null), "VALIDATION_FAILED"),
                Arguments.of("제목 공백", req("ETC", "   ", "2026-12-10", null, null, null), "VALIDATION_FAILED"),
                Arguments.of("제목 101자", req("ETC", "가".repeat(101), "2026-12-10", null, null, null), "VALIDATION_FAILED"),
                Arguments.of("메모 501자", req("ETC", "t", "2026-12-10", null, "가".repeat(501), null), "VALIDATION_FAILED"),
                Arguments.of("공고 번호 0", req("ETC", "t", "2026-12-10", null, null, 0L), "VALIDATION_FAILED"),
                Arguments.of("공고 번호 음수", req("ETC", "t", "2026-12-10", null, null, -3L), "VALIDATION_FAILED"));
    }

    @ParameterizedTest(name = "[{index}] {0} → 400 {2}")
    @MethodSource("invalidBodies")
    void 잘못된_값은_400이고_저장되지_않는다(String name, String request, String code) throws Exception {
        create(ME, request).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(code));
        assertThat(rows(me)).isZero();
    }

    @Test void 제목_메모_오류는_fieldErrors에_칸_이름이_있다() throws Exception {
        create(ME, req("ETC", "", "2026-12-10", null, "가".repeat(501), null)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='title')]").exists())
                .andExpect(jsonPath("$.fieldErrors[?(@.field=='memo')]").exists());
    }

    @Test void 종류_오류가_날짜_오류보다_먼저이고_날짜_오류가_시각_오류보다_먼저다() throws Exception {
        create(ME, req("MEETING", "t", "2026-13-01", "25:00", null, null)).andExpect(jsonPath("$.code").value("INVALID_SCHEDULE_TYPE"));
        create(ME, req("ETC", "t", "2026-13-01", "25:00", null, null)).andExpect(jsonPath("$.code").value("INVALID_SCHEDULE_DATE"));
        create(ME, req("ETC", "t", "2026-12-10", "25:00", null, null)).andExpect(jsonPath("$.code").value("INVALID_SCHEDULE_TIME"));
    }

    @ParameterizedTest(name = "[{index}] 읽을 수 없는 본문 {0} → 400")
    @ValueSource(strings = { "not json", "[]", "{\"type\":{\"a\":1}}", "{\"type\":\"ETC\",\"title\":[\"t\"],\"scheduleDate\":\"2026-12-10\"}",
            "{\"type\":\"ETC\",\"title\":\"t\",\"scheduleDate\":\"2026-12-10\",\"postingId\":\"abc\"}" })
    void 읽을_수_없는_본문은_400이다(String request) throws Exception {
        create(ME, request).andExpect(status().isBadRequest());
        assertThat(rows(me)).isZero();
    }

    @Test void 없는_공고는_404_POSTING_NOT_FOUND이고_행이_생기지_않는다() throws Exception {
        create(ME, req("ETC", "t", "2026-12-10", null, null, 999_999L)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
        long gone = newPosting("곧 사라질 공고");
        db.update("DELETE FROM job_posting WHERE id=?", gone);
        create(ME, req("ETC", "t", "2026-12-10", null, null, gone)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
        assertThat(rows(me)).isZero();
    }

    @Test void 같은_날짜에_일정을_여러_건_만들_수_있다() throws Exception {
        for (int i = 0; i < 3; i++) create(ME, basic("같은 날 " + i, "2026-12-10")).andExpect(status().isCreated());
        assertThat(titles(read(ME, RANGE))).containsExactly("같은 날 0", "같은 날 1", "같은 날 2");
    }

    // ================= 목록(GET) =================

    @Test void 목록은_날짜_순이고_같은_날은_시각_미정이_먼저_그다음_시각_순_같으면_id_순이다() throws Exception {
        insertRow(me, "12/11 오전", "2026-12-11", "09:00:00");
        insertRow(me, "12/10 오후", "2026-12-10", "15:00:00");
        insertRow(me, "12/10 미정 A", "2026-12-10", null);
        insertRow(me, "12/10 오전", "2026-12-10", "09:30:00");
        insertRow(me, "12/10 미정 B", "2026-12-10", null);
        insertRow(me, "12/10 오전 같은 시각", "2026-12-10", "09:30:00");
        insertRow(me, "12/09", "2026-12-09", "23:00:00");
        assertThat(titles(read(ME, RANGE).andExpect(status().isOk()))).containsExactly(
                "12/09", "12/10 미정 A", "12/10 미정 B", "12/10 오전", "12/10 오전 같은 시각", "12/10 오후", "12/11 오전");
    }

    @Test void from과_to_날짜의_일정은_포함하고_밖은_빠진다() throws Exception {
        insertRow(me, "범위 앞", "2026-11-30", null);
        insertRow(me, "첫날", "2026-12-01", null);
        insertRow(me, "마지막 날", "2026-12-31", "23:59:00");
        insertRow(me, "범위 뒤", "2027-01-01", null);
        assertThat(titles(read(ME, RANGE))).containsExactly("첫날", "마지막 날");
        // 하루짜리 범위(from == to)
        assertThat(titles(read(ME, "/api/schedules?from=2026-12-31&to=2026-12-31"))).containsExactly("마지막 날");
    }

    @Test void 일정이_없으면_빈_items이고_항목은_정해진_키뿐이다() throws Exception {
        read(ME, RANGE).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        create(ME, req("DEADLINE", "마감", "2026-12-20", "18:00", "메모", p2)).andExpect(status().isCreated());
        JsonNode list = body(read(ME, RANGE).andExpect(status().isOk()));
        assertThat(list.get("items")).hasSize(1);
        assertThat(keysOf(list.get("items").get(0))).isEqualTo(ITEM_KEYS);
        assertThat(keysOf(list)).containsExactly("items");
    }

    @Test void 연결한_공고의_제목과_회사는_저장_때의_복사본이_아니라_지금_공고_값이다() throws Exception {
        create(ME, req("DEADLINE", "마감", "2026-12-20", null, null, p1)).andExpect(status().isCreated());
        db.update("UPDATE job_posting SET title='바뀐 제목', company='바뀐 회사' WHERE id=?", p1);
        read(ME, RANGE).andExpect(jsonPath("$.items[0].postingTitle").value("바뀐 제목")).andExpect(jsonPath("$.items[0].company").value("바뀐 회사"))
                .andExpect(jsonPath("$.items[0].postingId").value((int) p1));
    }

    @Test void 남의_일정은_내_목록에_섞이지_않는다() throws Exception {
        create(OTHER, req("INTERVIEW", "남의 비밀 일정", "2026-12-10", null, "남의 메모", p1)).andExpect(status().isCreated());
        create(ME, basic("내 일정", "2026-12-10")).andExpect(status().isCreated());
        String list = read(ME, RANGE).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain("남의 비밀 일정").doesNotContain("남의 메모");
        assertThat(titles(read(ME, RANGE))).containsExactly("내 일정");
        assertThat(titles(read(OTHER, RANGE))).containsExactly("남의 비밀 일정");
    }

    /** 매퍼 문장 하나하나도 주인 조건을 가진다. 서비스가 이미 잠가 둔 번호만 넘기더라도 한 겹 더 막는 장치라 직접 부른다. */
    @Test void 매퍼는_남의_일정_번호로는_읽기_잠금_수정_삭제를_하지_못한다() throws Exception {
        long id = body(create(OTHER, basic("남의 일정", "2026-12-10")).andExpect(status().isCreated())).get("id").asLong();
        assertThat(mapper.findOne(id, me)).isEmpty();
        assertThat(mapper.lockSchedule(id, me)).isEmpty();
        assertThat(mapper.updateSchedule(id, me, null, "ETC", "뺏기", LocalDate.of(2026, 12, 11), null, null, LocalDateTime.of(2026, 12, 5, 10, 0))).isZero();
        assertThat(mapper.deleteSchedule(id, me)).isZero();
        assertThat(mapper.findRange(me, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31))).isEmpty();
        assertThat(mapper.findOne(id, other)).isPresent();
        assertThat(db.queryForObject("SELECT title FROM user_schedule WHERE id=?", String.class, id)).isEqualTo("남의 일정");
    }

    /** 범위 오류 표. from·to 는 둘 다 필수이고 366일을 넘거나 거꾸로이거나 2000~2100년 밖이면 400 INVALID_DATE_RANGE 다. */
    @ParameterizedTest(name = "[{index}] {0} → 400 INVALID_DATE_RANGE")
    @ValueSource(strings = { "", "from=2026-12-01", "to=2026-12-31", "from=&to=", "from=2026-12-01&to=", "from=2026-12-01&to=내일",
            "from=2026-02-30&to=2026-03-01", "from=2026-12-31&to=2026-12-01", "from=2026-01-01&to=2027-01-02",
            "from=1999-12-31&to=2000-01-02", "from=2100-12-30&to=2101-01-01", "from=20261201&to=20261231" })
    void 범위가_틀리면_400_INVALID_DATE_RANGE(String query) throws Exception {
        read(ME, "/api/schedules" + (query.isEmpty() ? "" : "?" + query)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATE_RANGE"));
    }

    @Test void 범위는_366일까지_받고_윤년_한_해를_다_볼_수_있다() throws Exception {
        insertRow(me, "윤년 마지막 날", "2028-12-31", null);
        read(ME, "/api/schedules?from=2028-01-01&to=2028-12-31").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].title").value("윤년 마지막 날"));
        read(ME, "/api/schedules?from=2026-01-01&to=2026-12-31").andExpect(status().isOk());
        read(ME, "/api/schedules?from=2026-01-01&to=2027-01-01").andExpect(status().isOk());   // 365일 + 1 = 366일
        read(ME, "/api/schedules?from=2026-01-01&to=2027-01-02").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DATE_RANGE"));
        read(ME, "/api/schedules?from=2000-01-01&to=2000-01-01").andExpect(status().isOk());
        read(ME, "/api/schedules?from=2100-12-31&to=2100-12-31").andExpect(status().isOk());
    }

    // ================= 바꾸기(PATCH) =================

    @Test void 바꾸면_200이고_같은_id에_통째로_바뀐다() throws Exception {
        long id = body(create(ME, req("DEADLINE", "처음", "2026-12-10", "10:00", "처음 메모", p1)).andExpect(status().isCreated())).get("id").asLong();
        JsonNode item = body(change(ME, id, req("INTERVIEW", "나중", "2026-12-12", "15:30", "나중 메모", p2)).andExpect(status().isOk()));
        assertThat(keysOf(item)).isEqualTo(ITEM_KEYS);
        assertThat(item.get("id").asLong()).isEqualTo(id);
        assertThat(item.get("type").asString()).isEqualTo("INTERVIEW");
        assertThat(item.get("title").asString()).isEqualTo("나중");
        assertThat(item.get("scheduleDate").asString()).isEqualTo("2026-12-12");
        assertThat(item.get("scheduleTime").asString()).isEqualTo("15:30");
        assertThat(item.get("memo").asString()).isEqualTo("나중 메모");
        assertThat(item.get("postingId").asLong()).isEqualTo(p2);
        assertThat(item.get("postingTitle").asString()).isEqualTo("데이터 분석가");
        assertThat(item.get("company").asString()).isEqualTo("테스트회사");
        assertThat(rows(me)).isEqualTo(1);
    }

    @Test void 안_보낸_시각_메모_공고는_비워진다() throws Exception {
        long id = body(create(ME, req("DEADLINE", "처음", "2026-12-10", "10:00", "처음 메모", p1))).get("id").asLong();
        JsonNode item = body(change(ME, id, basic("비움", "2026-12-10")).andExpect(status().isOk()));
        for (String key : List.of("scheduleTime", "memo", "postingId", "postingTitle", "company")) assertThat(item.get(key).isNull()).as(key).isTrue();
        assertThat(db.queryForObject("SELECT schedule_time FROM user_schedule WHERE id=?", java.sql.Time.class, id)).isNull();
        assertThat(db.queryForObject("SELECT memo FROM user_schedule WHERE id=?", String.class, id)).isNull();
        assertThat(db.queryForObject("SELECT posting_id FROM user_schedule WHERE id=?", Long.class, id)).isNull();
    }

    @Test void 바꾼_일정은_목록에서_새_날짜_자리로_옮겨간다() throws Exception {
        long first = body(create(ME, basic("먼저", "2026-12-05"))).get("id").asLong();
        create(ME, basic("나중", "2026-12-06")).andExpect(status().isCreated());
        change(ME, first, basic("먼저였던 것", "2026-12-20")).andExpect(status().isOk());
        assertThat(titles(read(ME, RANGE))).containsExactly("나중", "먼저였던 것");
    }

    @Test void 값이_틀리면_400이고_기존_행은_그대로이다() throws Exception {
        long id = body(create(ME, req("DEADLINE", "그대로", "2026-12-10", "10:00", "메모", p1))).get("id").asLong();
        for (String bad : List.of(req("MEETING", "바뀜", "2026-12-11", null, null, null), req("ETC", "바뀜", "2026-13-11", null, null, null),
                req("ETC", "바뀜", "2026-12-11", "25:00", null, null), req("ETC", "", "2026-12-11", null, null, null))) {
            change(ME, id, bad).andExpect(status().isBadRequest());
        }
        read(ME, RANGE).andExpect(jsonPath("$.items[0].title").value("그대로")).andExpect(jsonPath("$.items[0].type").value("DEADLINE"))
                .andExpect(jsonPath("$.items[0].scheduleTime").value("10:00")).andExpect(jsonPath("$.items[0].postingId").value((int) p1));
    }

    @Test void 없는_공고로_바꾸면_404이고_기존_행은_그대로이다() throws Exception {
        long id = body(create(ME, req("ETC", "그대로", "2026-12-10", null, null, p1))).get("id").asLong();
        change(ME, id, req("ETC", "바뀜", "2026-12-10", null, null, 999_999L)).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
        read(ME, RANGE).andExpect(jsonPath("$.items[0].title").value("그대로")).andExpect(jsonPath("$.items[0].postingId").value((int) p1));
    }

    @Test void 없는_일정을_바꾸면_404_SCHEDULE_NOT_FOUND이고_일정_404가_공고_404보다_먼저다() throws Exception {
        change(ME, 999_999L, basic("t", "2026-12-10")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"));
        change(ME, 999_999L, req("ETC", "t", "2026-12-10", null, null, 999_999L)).andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"));
        assertThat(rows(me)).isZero();
    }

    // ================= 지우기(DELETE) =================

    @Test void 지우면_204이고_다시_지우면_404이다() throws Exception {
        long id = body(create(ME, basic("지울 일정", "2026-12-10"))).get("id").asLong();
        remove(ME, id).andExpect(status().isNoContent());
        assertThat(rows(me)).isZero();
        remove(ME, id).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"));
        remove(ME, 999_999L).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"));
    }

    @Test void 일정을_지워도_연결한_공고와_다른_일정은_그대로이다() throws Exception {
        long keep = body(create(ME, req("ETC", "남길 일정", "2026-12-10", null, null, p1))).get("id").asLong();
        long drop = body(create(ME, req("ETC", "지울 일정", "2026-12-10", null, null, p1))).get("id").asLong();
        remove(ME, drop).andExpect(status().isNoContent());
        assertThat(count("SELECT COUNT(*) FROM job_posting WHERE id=?", p1)).isEqualTo(1);
        assertThat(titles(read(ME, RANGE))).containsExactly("남길 일정");
        assertThat(keep).isNotEqualTo(drop);
    }

    // ================= 남의 것 =================

    @Test void 남의_일정은_바꿀_수도_지울_수도_없고_없는_일정과_같은_404이다() throws Exception {
        long id = body(create(OTHER, req("INTERVIEW", "남의 일정", "2026-12-10", "10:00", "남의 비밀 메모", null))).get("id").asLong();
        String patched = change(ME, id, basic("뺏기", "2026-12-11")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"))
                .andReturn().getResponse().getContentAsString();
        String deleted = remove(ME, id).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"))
                .andReturn().getResponse().getContentAsString();
        assertThat(patched).doesNotContain("남의").doesNotContain("비밀");
        assertThat(deleted).doesNotContain("남의").doesNotContain("비밀");
        // 없는 일정 번호와 응답이 같다(존재를 구분할 수 없다)
        String missing = remove(ME, 999_999L).andReturn().getResponse().getContentAsString();
        assertThat(deleted.replaceAll("\"requestId\":\"[^\"]*\"", "")).isEqualTo(missing.replaceAll("\"requestId\":\"[^\"]*\"", ""));
        // 남의 행은 그대로이다
        assertThat(db.queryForMap("SELECT title, type, memo, schedule_date FROM user_schedule WHERE id=?", id).toString())
                .contains("남의 일정").contains("INTERVIEW").contains("남의 비밀 메모").contains("2026-12-10");
        assertThat(rows(other)).isEqualTo(1);
    }

    // ================= 개수 한도 =================

    @Test void 한_사람이_가질_수_있는_일정은_500건이고_넘으면_409_SCHEDULE_LIMIT이다() throws Exception {
        db.update("INSERT INTO user_schedule(user_id,type,title,schedule_date) SELECT ?, 'ETC', 'x', '2026-12-10' FROM system_range(1, 500)", me);
        assertThat(rows(me)).isEqualTo(500);
        create(ME, basic("501번째", "2026-12-10")).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCHEDULE_LIMIT"));
        assertThat(rows(me)).isEqualTo(500);
        // 바꾸기·지우기는 한도와 상관없다. 하나 지우면 다시 만들 수 있다
        long id = db.queryForObject("SELECT MIN(id) FROM user_schedule WHERE user_id=?", Long.class, me);
        change(ME, id, basic("바꿈", "2026-12-11")).andExpect(status().isOk());
        remove(ME, id).andExpect(status().isNoContent());
        create(ME, basic("다시 만든 일정", "2026-12-10")).andExpect(status().isCreated());
        // 한도는 사람마다 따로 센다
        create(OTHER, basic("남의 첫 일정", "2026-12-10")).andExpect(status().isCreated());
    }

    @Test void 한도_바로_아래인_499건에서는_만들어진다() throws Exception {
        db.update("INSERT INTO user_schedule(user_id,type,title,schedule_date) SELECT ?, 'ETC', 'x', '2026-12-10' FROM system_range(1, 499)", me);
        create(ME, basic("500번째", "2026-12-10")).andExpect(status().isCreated());
        assertThat(rows(me)).isEqualTo(500);
    }

    // ================= 공고 삭제 보호 =================

    @Test void 일정이_연결된_공고는_운영자도_지울_수_없고_일정을_지우면_지워진다() throws Exception {
        newUser("sch-admin", "관리자");
        long linked = newPosting("일정이 걸린 공고");
        long scheduleId = body(create(ME, req("DEADLINE", "마감", "2026-12-10", null, null, linked)).andExpect(status().isCreated())).get("id").asLong();
        mvc.perform(delete("/api/admin/postings/{id}", linked).with(user("sch-admin").roles("ADMIN")).with(this::realCsrf))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("POSTING_IN_USE"));
        assertThat(count("SELECT COUNT(*) FROM job_posting WHERE id=?", linked)).isEqualTo(1);
        // 일정과 연결은 그대로이다
        read(ME, RANGE).andExpect(jsonPath("$.items[0].postingId").value((int) linked));
        // 연결을 끊으면(일정을 지우면) 공고를 지울 수 있다
        remove(ME, scheduleId).andExpect(status().isNoContent());
        mvc.perform(delete("/api/admin/postings/{id}", linked).with(user("sch-admin").roles("ADMIN")).with(this::realCsrf)).andExpect(status().isNoContent());
        assertThat(count("SELECT COUNT(*) FROM job_posting WHERE id=?", linked)).isZero();
    }

    // ================= 로그인·탈퇴·CSRF =================

    @Test void 비로그인은_모든_요청이_401이다() throws Exception {
        long id = body(create(ME, basic("내 일정", "2026-12-10"))).get("id").asLong();
        mvc.perform(get(RANGE)).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(post("/api/schedules").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(basic("t", "2026-12-10"))).andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/schedules/{id}", id).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(basic("t", "2026-12-10"))).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/schedules/{id}", id).with(this::realCsrf)).andExpect(status().isUnauthorized());
        assertThat(rows(me)).isEqualTo(1);
    }

    @Test void 탈퇴한_회원은_모든_요청이_401이고_행이_생기지_않는다() throws Exception {
        long id = insertRow(me, "탈퇴 전 일정", "2026-12-10", null);
        db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", me);
        read(ME, RANGE).andExpect(status().isUnauthorized());
        create(ME, basic("t", "2026-12-10")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        change(ME, id, basic("바뀜", "2026-12-10")).andExpect(status().isUnauthorized());
        remove(ME, id).andExpect(status().isUnauthorized());
        assertThat(rows(me)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT title FROM user_schedule WHERE id=?", String.class, id)).isEqualTo("탈퇴 전 일정");
    }

    @Test void CSRF_토큰이_없으면_만들기_바꾸기_지우기는_403이다() throws Exception {
        long id = insertRow(me, "그대로", "2026-12-10", null);
        mvc.perform(post("/api/schedules").with(user(ME)).contentType(MediaType.APPLICATION_JSON).content(basic("t", "2026-12-10"))).andExpect(status().isForbidden());
        mvc.perform(patch("/api/schedules/{id}", id).with(user(ME)).contentType(MediaType.APPLICATION_JSON).content(basic("바뀜", "2026-12-10"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/schedules/{id}", id).with(user(ME))).andExpect(status().isForbidden());
        assertThat(rows(me)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT title FROM user_schedule WHERE id=?", String.class, id)).isEqualTo("그대로");
    }

    @Test void 일정_번호가_숫자가_아니면_이_API의_경로가_아니다() throws Exception {
        mvc.perform(delete("/api/schedules/abc").with(user(ME)).with(this::realCsrf)).andExpect(status().is4xxClientError());
        mvc.perform(patch("/api/schedules/abc").with(user(ME)).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(basic("t", "2026-12-10"))).andExpect(status().is4xxClientError());
    }

}
