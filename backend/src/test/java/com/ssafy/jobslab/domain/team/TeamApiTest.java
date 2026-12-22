package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.auth.WithdrawalService;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * JL11 팀 초대·작업 피드백 API (WD-01). 권한 표(설계 5절)를 한 줄씩 확인한다.
 * 사용자: a(주인) · b·c(a 와 같은 팀) · d(다른 팀) · e(팀 없음). 닉네임·초대 코드는 모두 가짜 값이다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "team-a")
class TeamApiTest {

    /** 공유 목록·피드백 응답에 나오면 안 되는 표시. 체크아웃 메모와 결과물 링크에 넣어 둔다. */
    static final String SECRET = "TEAM-SECRET-MARK";
    static final String CODE_FORMAT = "[A-HJ-NP-Z2-9]{8}";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @Autowired WithdrawalService withdrawals;

    long a, b, c, d, e;
    long expA, expA2, expB;

    // FollowApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    ResultActions read(String login, String path, Object... vars) throws Exception {
        return mvc.perform(get(path, vars).with(user(login)));
    }

    ResultActions send(String login, MockHttpServletRequestBuilder builder, String body) throws Exception {
        if (body != null) builder.contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(builder.with(user(login)).with(this::realCsrf));
    }

    JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    long newUser(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, "x", "비공개이름", nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long newExperience(long owner, String doneDate, String task) {
        db.update("INSERT INTO experience (user_id,done_date,type,task,output_link) VALUES (?,?,'PROJECT',?,?)", owner, java.sql.Date.valueOf(doneDate), task, "https://example.com/" + SECRET);
        long id = db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
        db.update("INSERT INTO experience_competency (experience_id,competency_id,level) VALUES (?,1,2),(?,2,1)", id, id);
        db.update("INSERT INTO checkin (user_id,experience_id,job_role_id,reason,difficulty,done_date) VALUES (?,?,1,'VOLUNTEER',?,?)", owner, id, SECRET, java.sql.Date.valueOf(doneDate));
        return id;
    }

    @BeforeEach void users() {
        a = newUser("team-a", "가나다");
        b = newUser("team-b", "라마바");
        c = newUser("team-c", "사아자");
        d = newUser("team-d", "차카타");
        e = newUser("team-e", "파하");
        expA = newExperience(a, "2026-11-02", "회원 API 만들기");
        expA2 = newExperience(a, "2026-11-03", "주문 조회 쿼리 튜닝");
        expB = newExperience(b, "2026-11-04", "화면 와이어프레임 보기");
    }

    // ---- 도우미: 한 줄로 팀·공유·피드백을 만든다 ----

    String createTeam(String login, String name) throws Exception {
        return body(send(login, post("/api/teams"), "{\"name\":\"" + name + "\"}").andExpect(status().isCreated())).get("inviteCode").asString();
    }

    void join(String login, String code) throws Exception {
        send(login, post("/api/teams/join"), "{\"inviteCode\":\"" + code + "\"}").andExpect(status().isOk());
    }

    void share(String login, long experienceId) throws Exception {
        send(login, post("/api/teams/me/shares"), "{\"experienceId\":" + experienceId + "}").andExpect(status().isCreated());
    }

    long feedback(String login, long experienceId, String text) throws Exception {
        return body(send(login, post("/api/experiences/{id}/feedbacks", experienceId), "{\"body\":\"" + text + "\"}")
                .andExpect(status().isCreated())).get("id").asLong();
    }

    /** a 가 팀을 만들고 b·c 가 합류, a 가 expA 를 공유한 상태. 초대 코드를 돌려준다. */
    String teamOfAbc() throws Exception {
        String code = createTeam("team-a", "백엔드 스터디");
        join("team-b", code);
        join("team-c", code);
        share("team-a", expA);
        return code;
    }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    // 같은 DB 를 쓰는 다른 테스트가 남긴 행이 섞이지 않도록 이 테스트의 사용자·경험으로 좁혀서 센다.
    int teams() { return count("SELECT COUNT(*) FROM team WHERE created_by IN (?,?,?,?,?)", a, b, c, d, e); }
    int members() { return count("SELECT COUNT(*) FROM team_member WHERE user_id IN (?,?,?,?,?)", a, b, c, d, e); }
    int shares() { return count("SELECT COUNT(*) FROM team_share WHERE experience_id IN (?,?,?)", expA, expA2, expB); }
    int feedbacks() { return count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id IN (?,?,?)", expA, expA2, expB); }

    // ================= 팀 만들기·합류 =================

    @Test void 팀_만들기는_201과_8자_코드를_주고_만든_사람이_첫_팀원이다() throws Exception {
        send("team-a", post("/api/teams"), "{\"name\":\"  백엔드 스터디  \"}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("백엔드 스터디"))
                .andExpect(jsonPath("$.inviteCode", matchesPattern(CODE_FORMAT)))
                .andExpect(jsonPath("$.memberCount").value(1))
                .andExpect(jsonPath("$.members[0].id").value(a))
                .andExpect(jsonPath("$.members[0].nickname").value("가나다"))
                .andExpect(jsonPath("$.members[0].me").value(true))
                // 이름·로그인 아이디는 응답에 없다
                .andExpect(jsonPath("$.members[0].name").doesNotExist()).andExpect(jsonPath("$.members[0].loginId").doesNotExist());
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", a)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT created_by FROM team WHERE created_by=?", Long.class, a)).isEqualTo(a);
    }

    @Test void 팀_이름은_1자_이상_30자_이하다() throws Exception {
        for (String bad : new String[] { "", "   ", "가".repeat(31) }) {
            send("team-a", post("/api/teams"), "{\"name\":\"" + bad + "\"}").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED")).andExpect(jsonPath("$.fieldErrors[0].field").value("name"));
        }
        send("team-a", post("/api/teams"), "{}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        send("team-a", post("/api/teams"), "{\"name\":\"" + "가".repeat(30) + "\"}").andExpect(status().isCreated());
        assertThat(teams()).isEqualTo(1);
    }

    @Test void 한_사람은_한_팀만_두_번째_만들기와_합류는_409_ALREADY_IN_TEAM() throws Exception {
        String codeA = createTeam("team-a", "첫 팀");
        String codeB = createTeam("team-b", "둘째 팀");
        send("team-a", post("/api/teams"), "{\"name\":\"또 팀\"}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_IN_TEAM"));
        send("team-a", post("/api/teams/join"), "{\"inviteCode\":\"" + codeB + "\"}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_IN_TEAM"));
        // 같은 팀에 다시 합류해도, 없는 코드를 넣어도 이미 팀이 있으면 409 (코드를 바꿔 넣어 다른 팀을 찾아내지 못하게)
        send("team-a", post("/api/teams/join"), "{\"inviteCode\":\"" + codeA + "\"}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_IN_TEAM"));
        send("team-a", post("/api/teams/join"), "{\"inviteCode\":\"ZZZZZZZZ\"}").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_IN_TEAM"));
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", a)).isEqualTo(1);
        assertThat(teams()).isEqualTo(2);
    }

    @Test void 팀이_없으면_내_팀은_200_빈_본문이고_다른_팀_API는_404_NOT_IN_TEAM() throws Exception {
        // 서버는 null 을 JSON null 이 아니라 빈 본문으로 쓴다. 화면(getMyTeam)은 둘 다 팀 없음으로 읽는다.
        read("team-e", "/api/teams/me").andExpect(status().isOk()).andExpect(content().string(""));
        read("team-e", "/api/teams/me/shares").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_IN_TEAM"));
        send("team-e", post("/api/teams/me/shares"), "{\"experienceId\":" + expA + "}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_IN_TEAM"));
        send("team-e", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        createTeam("team-e", "새 팀");
        read("team-e", "/api/teams/me").andExpect(status().isOk()).andExpect(jsonPath("$.name").value("새 팀"));
    }

    @Test void 소문자_코드로도_합류하고_팀원_목록은_보는_사람_기준으로_me가_바뀐다() throws Exception {
        String code = createTeam("team-a", "스터디");
        send("team-b", post("/api/teams/join"), "{\"inviteCode\":\"" + code.toLowerCase() + "\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("스터디")).andExpect(jsonPath("$.inviteCode").value(code))
                .andExpect(jsonPath("$.memberCount").value(2)).andExpect(jsonPath("$.members", hasSize(2)))
                .andExpect(jsonPath("$.members[1].id").value(b)).andExpect(jsonPath("$.members[1].me").value(true));
        read("team-a", "/api/teams/me").andExpect(jsonPath("$.members[0].me").value(true)).andExpect(jsonPath("$.members[1].me").value(false))
                .andExpect(jsonPath("$.members[1].nickname").value("라마바"));
    }

    @Test void 없는_코드는_404_형식이_틀린_코드는_400() throws Exception {
        send("team-b", post("/api/teams/join"), "{\"inviteCode\":\"ZZZZZZZZ\"}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("INVITE_CODE_NOT_FOUND"));
        // 짧음·긴 코드·헷갈리는 글자(0 O 1 I)·공백·빈 값·없는 칸
        for (String bad : new String[] { "ABC", "ABCDEFGHJ", "ABCDEFG0", "ABCDEFGO", "ABCDEFG1", "ABCDEFGI", "ABCD EFG", "" }) {
            send("team-b", post("/api/teams/join"), "{\"inviteCode\":\"" + bad + "\"}").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED")).andExpect(jsonPath("$.fieldErrors[0].field").value("inviteCode"));
        }
        send("team-b", post("/api/teams/join"), "{}").andExpect(status().isBadRequest());
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", b)).isZero();
    }

    @Test void 정원_10명이_차면_409_TEAM_FULL_한_명이_나가면_다시_합류된다() throws Exception {
        String code = createTeam("team-a", "꽉 찬 팀");
        long team = db.queryForObject("SELECT MAX(id) FROM team WHERE created_by=?", Long.class, a);
        for (int i = 0; i < 9; i++) {
            long filler = newUser("team-filler-" + i, "채움" + i);
            db.update("INSERT INTO team_member (team_id,user_id) VALUES (?,?)", team, filler);
        }
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE team_id=?", team)).isEqualTo(10);
        send("team-b", post("/api/teams/join"), "{\"inviteCode\":\"" + code + "\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("TEAM_FULL"));
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", b)).isZero();
        send("team-filler-0", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        join("team-b", code);
    }

    // ================= 나가기 =================

    @Test void 나가면_내_공유는_취소되고_내가_쓴_피드백은_남고_팀은_이어진다() throws Exception {
        teamOfAbc();
        share("team-b", expB);
        long mine = feedback("team-a", expB, "a 가 b 의 기록에 쓴 피드백");
        long theirs = feedback("team-b", expA, "b 가 a 의 기록에 쓴 피드백");

        send("team-a", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());

        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", a)).isZero();
        assertThat(count("SELECT COUNT(*) FROM team_share WHERE experience_id=?", expA)).isZero();            // 내 공유는 취소
        assertThat(count("SELECT COUNT(*) FROM team_share WHERE experience_id=?", expB)).isEqualTo(1);        // 남의 공유는 그대로
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE id=? AND author_id=?", mine, a)).isEqualTo(1); // 내가 쓴 것은 남는다
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE id=?", theirs)).isEqualTo(1);
        assertThat(teams()).isEqualTo(1);
        read("team-a", "/api/teams/me").andExpect(status().isOk()).andExpect(content().string(""));
        read("team-b", "/api/teams/me").andExpect(jsonPath("$.memberCount").value(2));
        // 나간 뒤 b 가 보던 a 의 기록은 공유가 꺼져 404, 주인 a 는 자기 기록의 피드백을 계속 본다(공유 꺼짐)
        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound());
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isOk()).andExpect(jsonPath("$.shared").value(false))
                .andExpect(jsonPath("$.items", hasSize(1)));
        // 이미 팀이 없어도 204
        send("team-a", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
    }

    @Test void 마지막_팀원이_나가면_팀과_공유와_피드백을_지우고_경험은_남는다() throws Exception {
        teamOfAbc();
        share("team-b", expB);
        feedback("team-b", expA, "b 가 쓴 피드백");
        feedback("team-c", expB, "c 가 쓴 피드백");
        send("team-b", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        send("team-c", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        assertThat(teams()).isEqualTo(1);
        long team = db.queryForObject("SELECT MAX(id) FROM team WHERE created_by=?", Long.class, a);

        send("team-a", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());

        assertThat(count("SELECT COUNT(*) FROM team WHERE id=?", team)).isZero();
        assertThat(members()).isZero();
        assertThat(shares()).isZero();
        assertThat(feedbacks()).isZero();
        assertThat(count("SELECT COUNT(*) FROM experience WHERE id IN (?,?,?)", expA, expA2, expB)).isEqualTo(3);
        // 새 팀은 다시 만들 수 있다
        createTeam("team-a", "새 출발");
    }

    // ================= 공유 =================

    @Test void 공유_켜기와_끄기는_내_경험만_중복은_409_끄기는_두_번_해도_204() throws Exception {
        createTeam("team-a", "스터디");
        send("team-a", post("/api/teams/me/shares"), "{\"experienceId\":" + expA + "}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.experienceId").value(expA)).andExpect(jsonPath("$.shared").value(true));
        send("team-a", post("/api/teams/me/shares"), "{\"experienceId\":" + expA + "}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_SHARED"));
        // 남의 경험·없는 경험은 404, 칸이 없거나 0 이하면 400
        send("team-a", post("/api/teams/me/shares"), "{\"experienceId\":" + expB + "}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        send("team-a", post("/api/teams/me/shares"), "{\"experienceId\":999999}").andExpect(status().isNotFound());
        send("team-a", post("/api/teams/me/shares"), "{}").andExpect(status().isBadRequest());
        send("team-a", post("/api/teams/me/shares"), "{\"experienceId\":0}").andExpect(status().isBadRequest());
        assertThat(shares()).isEqualTo(1);

        send("team-a", delete("/api/teams/me/shares/{id}", expA), null).andExpect(status().isNoContent());
        send("team-a", delete("/api/teams/me/shares/{id}", expA), null).andExpect(status().isNoContent());
        send("team-a", delete("/api/teams/me/shares/{id}", expB), null).andExpect(status().isNotFound());
        assertThat(shares()).isZero();
    }

    @Test void 팀이_없으면_공유는_404_NOT_IN_TEAM_공유_끄기는_204() throws Exception {
        send("team-e", post("/api/teams/me/shares"), "{\"experienceId\":" + expA + "}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_IN_TEAM"));
        long own = newExperience(e, "2026-11-05", "내 기록");
        send("team-e", delete("/api/teams/me/shares/{id}", own), null).andExpect(status().isNoContent());
        send("team-e", delete("/api/teams/me/shares/{id}", expA), null).andExpect(status().isNotFound());
        read("team-e", "/api/teams/me/shares").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("NOT_IN_TEAM"));
    }

    @Test void 공유_목록은_같은_팀원만_보고_체크아웃과_결과물_링크는_숨긴다() throws Exception {
        teamOfAbc();
        share("team-a", expA2);
        share("team-b", expB);
        feedback("team-c", expA, "피드백 하나");
        feedback("team-b", expA, "피드백 둘");

        ResultActions list = read("team-c", "/api/teams/me/shares").andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(3)).andExpect(jsonPath("$.content", hasSize(3)))
                // 최근 공유 순: b 의 기록 → a 의 두 번째 → a 의 첫 번째
                .andExpect(jsonPath("$.content[0].experienceId").value(expB)).andExpect(jsonPath("$.content[0].owner.nickname").value("라마바"))
                .andExpect(jsonPath("$.content[0].mine").value(false)).andExpect(jsonPath("$.content[0].feedbackCount").value(0))
                .andExpect(jsonPath("$.content[2].experienceId").value(expA)).andExpect(jsonPath("$.content[2].feedbackCount").value(2))
                .andExpect(jsonPath("$.content[2].task").value("회원 API 만들기")).andExpect(jsonPath("$.content[2].type").value("PROJECT"))
                .andExpect(jsonPath("$.content[2].doneDate").value("2026-11-02")).andExpect(jsonPath("$.content[2].competencies", hasSize(2)))
                .andExpect(jsonPath("$.content[2].competencies[0].competencyId").value(1)).andExpect(jsonPath("$.content[2].competencies[0].level").value(2));
        String text = list.andReturn().getResponse().getContentAsString();
        assertThat(text).doesNotContain(SECRET).doesNotContain("outputLink").doesNotContain("output_link").doesNotContain("checkin")
                .doesNotContain("비공개이름").doesNotContain("team-a").doesNotContain("loginId");
        read("team-a", "/api/teams/me/shares").andExpect(jsonPath("$.content[1].mine").value(true)).andExpect(jsonPath("$.content[0].mine").value(false));

        read("team-c", "/api/teams/me/shares?page=1&size=2").andExpect(jsonPath("$.content", hasSize(1))).andExpect(jsonPath("$.totalElements").value(3));
        read("team-c", "/api/teams/me/shares?size=51").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        read("team-c", "/api/teams/me/shares?page=-1").andExpect(status().isBadRequest());

        // 다른 팀(d)과 팀 없음(e)에게는 이 팀의 기록이 보이지 않는다
        createTeam("team-d", "다른 팀");
        read("team-d", "/api/teams/me/shares").andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0)).andExpect(jsonPath("$.content", hasSize(0)));
        read("team-e", "/api/teams/me/shares").andExpect(status().isNotFound());
    }

    // ================= 피드백 읽기·쓰기 =================

    @Test void 피드백은_같은_팀원이_쓰고_주인과_팀원이_읽는다() throws Exception {
        teamOfAbc();
        send("team-b", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"  에러 코드를 표로 정리해 보세요.  \"}").andExpect(status().isCreated())
                .andExpect(jsonPath("$.body").value("에러 코드를 표로 정리해 보세요.")).andExpect(jsonPath("$.adopted").value(false))
                .andExpect(jsonPath("$.mine").value(true)).andExpect(jsonPath("$.author.id").value(b))
                .andExpect(jsonPath("$.author.nickname").value("라마바")).andExpect(jsonPath("$.author.withdrawn").value(false))
                .andExpect(jsonPath("$.author.left").value(false))
                .andExpect(jsonPath("$.author.name").doesNotExist()).andExpect(jsonPath("$.author.loginId").doesNotExist());
        feedback("team-c", expA, "테스트 범위가 궁금해요.");
        assertThat(db.queryForObject("SELECT experience_revision FROM peer_feedback WHERE experience_id=? ORDER BY id LIMIT 1", Integer.class, expA)).isEqualTo(1);

        for (String reader : new String[] { "team-a", "team-b", "team-c" }) {
            read(reader, "/api/experiences/{id}/feedbacks", expA).andExpect(status().isOk()).andExpect(jsonPath("$.shared").value(true))
                    .andExpect(jsonPath("$.items", hasSize(2))).andExpect(jsonPath("$.items[0].author.nickname").value("라마바"))
                    .andExpect(jsonPath("$.items[1].author.nickname").value("사아자"))
                    .andExpect(jsonPath("$.items[0].author.left").value(false)).andExpect(jsonPath("$.items[1].author.left").value(false));
        }
        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items[0].mine").value(true)).andExpect(jsonPath("$.items[1].mine").value(false));
        // 내 기록의 피드백이 없으면 빈 목록
        read("team-a", "/api/experiences/{id}/feedbacks", expA2).andExpect(status().isOk()).andExpect(jsonPath("$.shared").value(false)).andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test void 피드백_권한_내_기록은_403_다른_팀_팀_없음_공유_안_됨_없는_경험은_404() throws Exception {
        teamOfAbc();
        createTeam("team-d", "다른 팀");
        send("team-a", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"내 기록\"}").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("OWN_EXPERIENCE"));
        // 주인은 공유하지 않은 자기 기록에도 쓸 수 없다(403). 공유 안 된 남의 기록은 같은 팀이어도 404.
        send("team-a", post("/api/experiences/{id}/feedbacks", expA2), "{\"body\":\"내 기록\"}").andExpect(status().isForbidden());
        send("team-b", post("/api/experiences/{id}/feedbacks", expA2), "{\"body\":\"공유 안 됨\"}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        send("team-d", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"다른 팀\"}").andExpect(status().isNotFound());
        send("team-e", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"팀 없음\"}").andExpect(status().isNotFound());
        send("team-b", post("/api/experiences/{id}/feedbacks", 999999), "{\"body\":\"없는 경험\"}").andExpect(status().isNotFound());
        assertThat(feedbacks()).isZero();

        for (String outsider : new String[] { "team-d", "team-e" }) {
            read(outsider, "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        }
        read("team-b", "/api/experiences/{id}/feedbacks", expA2).andExpect(status().isNotFound());
        read("team-b", "/api/experiences/{id}/feedbacks", 999999).andExpect(status().isNotFound());
    }

    @Test void 피드백_글은_1자_이상_500자_이하다() throws Exception {
        teamOfAbc();
        for (String bad : new String[] { "", "   ", "가".repeat(501) }) {
            send("team-b", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"" + bad + "\"}").andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_FAILED")).andExpect(jsonPath("$.fieldErrors[0].field").value("body"));
        }
        send("team-b", post("/api/experiences/{id}/feedbacks", expA), "{}").andExpect(status().isBadRequest());
        feedback("team-b", expA, "가".repeat(500));
        assertThat(feedbacks()).isEqualTo(1);
    }

    @Test void 팀을_나간_작성자의_피드백은_left가_true고_남은_팀원과_다른_팀으로_옮겨도_그_팀_기준이다() throws Exception {
        teamOfAbc();
        long fromB = feedback("team-b", expA, "나갈 사람이 쓴 피드백");
        long fromC = feedback("team-c", expA, "남는 사람이 쓴 피드백");

        send("team-b", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());

        // 남은 팀원(c)과 주인(a)이 읽는다. 나간 b 만 left=true, 이름과 id 는 그대로 보인다(탈퇴가 아니다).
        for (String reader : new String[] { "team-a", "team-c" }) {
            read(reader, "/api/experiences/{id}/feedbacks", expA).andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(2)))
                    .andExpect(jsonPath("$.items[0].id").value(fromB)).andExpect(jsonPath("$.items[0].author.id").value(b))
                    .andExpect(jsonPath("$.items[0].author.nickname").value("라마바")).andExpect(jsonPath("$.items[0].author.withdrawn").value(false))
                    .andExpect(jsonPath("$.items[0].author.left").value(true))
                    .andExpect(jsonPath("$.items[1].id").value(fromC)).andExpect(jsonPath("$.items[1].author.left").value(false));
        }
        // 나간 b 가 다른 팀에 들어가도 이 피드백은 "이 피드백의 팀" 기준이라 계속 left=true 다.
        createTeam("team-b", "다른 팀");
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items[0].author.left").value(true));
        // 주인이 채택한 응답에도 같은 값이 실린다.
        send("team-a", post("/api/feedbacks/{id}/adoption", fromB), null).andExpect(status().isOk()).andExpect(jsonPath("$.author.left").value(true));
        // 나간 b 가 합류했다가 같은 팀으로 돌아오면 다시 팀원이라 left=false 가 된다(옛 피드백도).
        send("team-b", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        String code = body(read("team-a", "/api/teams/me")).get("inviteCode").asString();
        join("team-b", code);
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items[0].author.left").value(false));
    }

    @Test void 팀을_나가면_공유된_경험의_읽기와_쓰기가_바로_막힌다() throws Exception {
        teamOfAbc();
        feedback("team-b", expA, "나가기 전");
        send("team-b", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());

        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound());
        send("team-b", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"나간 뒤\"}").andExpect(status().isNotFound());
        read("team-b", "/api/teams/me/shares").andExpect(status().isNotFound());
        // 다른 팀에 들어가도 이 팀의 공유 기록은 열리지 않는다
        createTeam("team-b", "다른 팀");
        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound());
        send("team-b", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"다른 팀에서\"}").andExpect(status().isNotFound());
        assertThat(feedbacks()).isEqualTo(1);
    }

    @Test void 공유를_끄면_팀원에게_피드백이_안_보이고_주인은_계속_본다() throws Exception {
        teamOfAbc();
        feedback("team-b", expA, "공유 중에 쓴 피드백");
        send("team-a", delete("/api/teams/me/shares/{id}", expA), null).andExpect(status().isNoContent());

        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound());
        send("team-c", post("/api/experiences/{id}/feedbacks", expA), "{\"body\":\"끈 뒤\"}").andExpect(status().isNotFound());
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.shared").value(false)).andExpect(jsonPath("$.items", hasSize(1)));
        read("team-b", "/api/teams/me/shares").andExpect(jsonPath("$.totalElements").value(0));
        // 다시 켜면 쓴 피드백이 다시 보인다
        share("team-a", expA);
        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items", hasSize(1)));
    }

    @Test void 새_팀에_다시_공유해도_이전_팀에서_쓴_피드백은_새_팀원에게_안_보인다() throws Exception {
        teamOfAbc();
        feedback("team-b", expA, "이전 팀에서 쓴 피드백");
        send("team-a", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        String codeY = createTeam("team-a", "새 팀");
        join("team-d", codeY);
        share("team-a", expA);

        read("team-d", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(0)));
        // 주인은 자기 기록에 달린 피드백을 모두 본다
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items", hasSize(1)));
        read("team-d", "/api/teams/me/shares").andExpect(jsonPath("$.content[0].feedbackCount").value(0));
        // 이전 팀(b·c)은 더 이상 이 기록을 보지 못한다
        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound());
    }

    // ================= 삭제 =================

    @Test void 피드백_삭제는_작성자만_보이는_사람은_403_안_보이는_사람은_404() throws Exception {
        teamOfAbc();
        createTeam("team-d", "다른 팀");
        long f = feedback("team-b", expA, "지울 피드백");

        send("team-a", delete("/api/feedbacks/{id}", f), null).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_AUTHOR")); // 주인도 못 지움
        send("team-c", delete("/api/feedbacks/{id}", f), null).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_AUTHOR"));
        send("team-d", delete("/api/feedbacks/{id}", f), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FEEDBACK_NOT_FOUND"));
        send("team-e", delete("/api/feedbacks/{id}", f), null).andExpect(status().isNotFound());
        send("team-b", delete("/api/feedbacks/{id}", 999999), null).andExpect(status().isNotFound());
        assertThat(feedbacks()).isEqualTo(1);

        // 공유를 끄면 팀원은 그 피드백이 보이지 않으니 404
        send("team-a", delete("/api/teams/me/shares/{id}", expA), null).andExpect(status().isNoContent());
        send("team-c", delete("/api/feedbacks/{id}", f), null).andExpect(status().isNotFound());
        // 작성자는 언제나 자기 글을 지운다 (공유가 꺼졌어도, 팀을 나간 뒤에도)
        send("team-b", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        send("team-b", delete("/api/feedbacks/{id}", f), null).andExpect(status().isNoContent());
        assertThat(feedbacks()).isZero();
    }

    // ================= 수정 (12/21 QA) =================

    String bodyOf(long feedbackId) { return db.queryForObject("SELECT body FROM peer_feedback WHERE id=?", String.class, feedbackId); }

    @Test void 피드백_수정은_작성자만_보이는_사람은_403_안_보이는_사람은_404() throws Exception {
        teamOfAbc();
        createTeam("team-d", "다른 팀");
        long f = feedback("team-b", expA, "고칠 피드백");
        String edit = "{\"body\":\"남이 고친 글\"}";

        send("team-a", patch("/api/feedbacks/{id}", f), edit).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_AUTHOR")); // 주인도 못 고침
        send("team-c", patch("/api/feedbacks/{id}", f), edit).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_AUTHOR"));
        send("team-d", patch("/api/feedbacks/{id}", f), edit).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FEEDBACK_NOT_FOUND"));
        send("team-e", patch("/api/feedbacks/{id}", f), edit).andExpect(status().isNotFound());
        send("team-b", patch("/api/feedbacks/{id}", 999999), edit).andExpect(status().isNotFound());
        assertThat(bodyOf(f)).isEqualTo("고칠 피드백");
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items[0].updatedAt").isEmpty());

        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"  고친 피드백  \"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(f)).andExpect(jsonPath("$.body").value("고친 피드백"))
                .andExpect(jsonPath("$.mine").value(true)).andExpect(jsonPath("$.updatedAt").isNotEmpty());
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items[0].body").value("고친 피드백"))
                .andExpect(jsonPath("$.items[0].updatedAt").isNotEmpty());
        assertThat(feedbacks()).isEqualTo(1);
    }

    @Test void 피드백_수정_글은_1자_이상_500자_이하고_그대로면_수정됨이_붙지_않는다() throws Exception {
        teamOfAbc();
        long f = feedback("team-b", expA, "Typo");
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"   \"}").andExpect(status().isBadRequest());
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"" + "가".repeat(501) + "\"}").andExpect(status().isBadRequest());
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\" Typo \"}").andExpect(status().isOk()).andExpect(jsonPath("$.updatedAt").isEmpty());
        assertThat(db.queryForObject("SELECT updated_at FROM peer_feedback WHERE id=?", java.sql.Timestamp.class, f)).isNull();
        // 대소문자만 바꿔도 고친 것이다(MySQL 기본 정렬 규칙은 대소문자를 같게 보므로 비교는 서버 코드가 한다)
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"typo\"}").andExpect(status().isOk()).andExpect(jsonPath("$.body").value("typo"));
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"" + "가".repeat(500) + "\"}").andExpect(status().isOk());
        assertThat(bodyOf(f)).hasSize(500);
    }

    @Test void 채택된_피드백은_409_FEEDBACK_ADOPTED고_채택을_취소하면_고칠_수_있다() throws Exception {
        teamOfAbc();
        long f = feedback("team-b", expA, "채택될 피드백");
        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isOk());
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"몰래 고친 글\"}").andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("FEEDBACK_ADOPTED"));
        assertThat(bodyOf(f)).isEqualTo("채택될 피드백");
        send("team-a", delete("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNoContent());
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"다시 고친 글\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.adopted").value(false));
    }

    @Test void 공유가_꺼지거나_팀을_나가면_작성자도_고칠_수_없고_지우기는_된다() throws Exception {
        teamOfAbc();
        long f = feedback("team-b", expA, "남은 피드백");
        send("team-a", delete("/api/teams/me/shares/{id}", expA), null).andExpect(status().isNoContent());
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"고친 글\"}").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("FEEDBACK_NOT_FOUND"));
        share("team-a", expA);
        send("team-b", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());
        send("team-b", patch("/api/feedbacks/{id}", f), "{\"body\":\"고친 글\"}").andExpect(status().isNotFound());
        assertThat(bodyOf(f)).isEqualTo("남은 피드백");
        send("team-b", delete("/api/feedbacks/{id}", f), null).andExpect(status().isNoContent());
    }

    // ================= 채택 =================

    @Test void 채택은_기록_주인만_볼_수_있는_사람은_403_NOT_OWNER_안_보이는_사람은_404() throws Exception {
        teamOfAbc();
        createTeam("team-d", "다른 팀");
        long f = feedback("team-b", expA, "채택할 피드백");

        send("team-b", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_OWNER")); // 작성자도 못 함
        send("team-c", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_OWNER"));
        send("team-d", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("FEEDBACK_NOT_FOUND"));
        send("team-e", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNotFound());
        send("team-a", post("/api/feedbacks/{id}/adoption", 999999), null).andExpect(status().isNotFound());
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE adopted=TRUE AND experience_id IN (?,?,?)", expA, expA2, expB)).isZero();

        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(f))
                .andExpect(jsonPath("$.adopted").value(true)).andExpect(jsonPath("$.mine").value(false));
        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isOk()).andExpect(jsonPath("$.adopted").value(true)); // 두 번 해도 같은 결과
        assertThat(db.queryForObject("SELECT adopted_at IS NOT NULL FROM peer_feedback WHERE id=?", Boolean.class, f)).isTrue();
        read("team-c", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items[0].adopted").value(true));

        send("team-b", delete("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_OWNER"));
        send("team-d", delete("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNotFound());
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE adopted=TRUE AND experience_id IN (?,?,?)", expA, expA2, expB)).isEqualTo(1);
        send("team-a", delete("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNoContent());
        send("team-a", delete("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT adopted FROM peer_feedback WHERE id=?", Boolean.class, f)).isFalse();
        assertThat(db.queryForObject("SELECT adopted_at FROM peer_feedback WHERE id=?", java.sql.Timestamp.class, f)).isNull();
    }

    @Test void 공유를_꺼도_주인은_채택한_피드백을_계속_보고_팀을_나간_뒤에도_남는다() throws Exception {
        teamOfAbc();
        long adopted = feedback("team-b", expA, "채택한 피드백");
        feedback("team-c", expA, "채택 안 한 피드백");
        send("team-a", post("/api/feedbacks/{id}/adoption", adopted), null).andExpect(status().isOk());
        send("team-a", delete("/api/teams/me/membership"), null).andExpect(status().isNoContent());

        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isOk()).andExpect(jsonPath("$.shared").value(false))
                .andExpect(jsonPath("$.items", hasSize(2))).andExpect(jsonPath("$.items[0].adopted").value(true));
        // 주인은 팀 없이도 채택을 취소할 수 있다
        send("team-a", delete("/api/feedbacks/{id}/adoption", adopted), null).andExpect(status().isNoContent());
        send("team-a", post("/api/feedbacks/{id}/adoption", adopted), null).andExpect(status().isOk());
    }

    @Test void 채택된_피드백을_작성자가_지우면_채택도_사라진다() throws Exception {
        teamOfAbc();
        long f = feedback("team-b", expA, "채택될 피드백");
        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isOk());
        send("team-b", delete("/api/feedbacks/{id}", f), null).andExpect(status().isNoContent());
        read("team-a", "/api/experiences/{id}/feedbacks", expA).andExpect(jsonPath("$.items", hasSize(0)));
        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isNotFound());
    }

    // ================= 탈퇴·삭제 =================

    @Test void 탈퇴한_작성자는_탈퇴한_사용자로_보이고_닉네임_id가_나오지_않는다() throws Exception {
        long w = newUser("team-w", "곧탈퇴");
        db.update("UPDATE users SET password_hash=? WHERE id=?", encoder.encode("password123"), w);
        String code = createTeam("team-a", "스터디");
        join("team-w", code);
        share("team-a", expA);
        long f = feedback("team-w", expA, "탈퇴 전에 쓴 피드백");
        join("team-b", code);

        withdrawals.withdraw(w, "password123");

        for (String reader : new String[] { "team-a", "team-b" }) {
            read(reader, "/api/experiences/{id}/feedbacks", expA).andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(1)))
                    .andExpect(jsonPath("$.items[0].id").value(f)).andExpect(jsonPath("$.items[0].body").value("탈퇴 전에 쓴 피드백"))
                    .andExpect(jsonPath("$.items[0].author.id").doesNotExist()).andExpect(jsonPath("$.items[0].author.nickname").value("탈퇴한 사용자"))
                    .andExpect(jsonPath("$.items[0].author.withdrawn").value(true)).andExpect(jsonPath("$.items[0].author.left").value(false))
                    .andExpect(jsonPath("$.items[0].mine").value(false));
        }
        // 탈퇴 회원은 팀원 목록에서 빠지고(team_member 삭제), 주인은 그 피드백을 채택할 수 있다
        read("team-a", "/api/teams/me").andExpect(jsonPath("$.memberCount").value(2)).andExpect(jsonPath("$.members", hasSize(2)));
        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isOk()).andExpect(jsonPath("$.author.withdrawn").value(true));
    }

    @Test void 경험을_지우면_공유와_피드백도_함께_사라지고_팀은_남는다() throws Exception {
        teamOfAbc();
        feedback("team-b", expA, "지워질 피드백");
        send("team-a", delete("/api/experiences/{id}", expA), null).andExpect(status().isNoContent());
        assertThat(shares()).isZero();
        assertThat(feedbacks()).isZero();
        read("team-b", "/api/experiences/{id}/feedbacks", expA).andExpect(status().isNotFound());
        read("team-b", "/api/teams/me/shares").andExpect(jsonPath("$.totalElements").value(0));
        assertThat(teams()).isEqualTo(1);
    }

    // ================= 분석에 영향 없음 =================

    @Test void 채택해도_분석_점수와_근거는_그대로다() throws Exception {
        db.update("UPDATE experience SET done_date=? WHERE id=?", java.sql.Date.valueOf("2026-11-02"), expA);
        db.update("INSERT INTO checkin (user_id,experience_id,job_role_id,reason,retry_intent,immersion,done_date) VALUES (?,?,1,'VOLUNTEER',4,3,?)", a, expA, java.sql.Date.valueOf("2026-11-02"));
        teamOfAbc();
        long f = feedback("team-b", expA, "점수에 반영되면 안 되는 피드백");
        String period = "{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}";
        long snap = body(send("team-a", post("/api/analyses"), period).andExpect(status().isCreated())).get("id").asLong();
        String analysisBefore = read("team-a", "/api/analyses/{id}", snap).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String evidenceBefore = read("team-a", "/api/analyses/{id}/roles/1/evidence", snap).andReturn().getResponse().getContentAsString();
        int evidenceRows = count("SELECT COUNT(*) FROM analysis_evidence");
        assertThat(analysisBefore).contains("\"status\":\"CURRENT\"");

        send("team-a", post("/api/feedbacks/{id}/adoption", f), null).andExpect(status().isOk());

        assertThat(read("team-a", "/api/analyses/{id}", snap).andReturn().getResponse().getContentAsString()).isEqualTo(analysisBefore);
        assertThat(read("team-a", "/api/analyses/{id}/roles/1/evidence", snap).andReturn().getResponse().getContentAsString()).isEqualTo(evidenceBefore);
        assertThat(count("SELECT COUNT(*) FROM analysis_evidence")).isEqualTo(evidenceRows);
        assertThat(evidenceBefore).doesNotContain("점수에 반영되면 안 되는 피드백");
        // 같은 기간으로 다시 분석해도 점수가 같다(피드백이 입력이 아니다)
        String again = body(send("team-a", post("/api/analyses"), period)).toString();
        assertThat(again).doesNotContain("점수에 반영되면 안 되는 피드백");
    }

}
