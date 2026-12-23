package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.InputStream;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mybatis.spring.SqlSessionTemplate;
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

import com.jayway.jsonpath.JsonPath;
import com.ssafy.jobslab.domain.auth.WithdrawalService;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * JL16a 경험 기록의 GitHub 근거 링크 API (WD-01): 붙이기·목록·떼기, 주소 규칙, 남의 것 404, 중복·한도 409, 삭제 연쇄,
 * 그리고 링크가 분석 점수·경험 응답·공유 화면에 영향이 없다는 것. 규칙 예시표는 src/test/resources/github-url-cases.json(프런트와 공용).
 * 실제 커밋을 겹치는 탈퇴·경험 삭제·동시 붙이기는 GithubLinkConcurrencyTest, 잠금 순서는 GithubLinkLockOrderTest.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class GithubLinkApiTest {

    static final String OWNER_LOGIN = "link-owner-login";
    static final String OTHER_LOGIN = "link-other-login";
    static final String PERIOD = "{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}";
    static final String REPO = "https://github.com/octo/hello";
    static final String PR = "https://github.com/octo/hello/pull/12";
    static final Set<String> ITEM_KEYS = new TreeSet<>(Set.of("id", "kind", "owner", "repo", "number", "url"));

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @Autowired WithdrawalService withdrawals;
    /** 테스트 전체가 한 트랜잭션이라 MyBatis 1차 캐시가 남는다. JdbcTemplate 으로 원본을 바꾼 뒤 비운다. */
    @Autowired SqlSessionTemplate sqlSession;

    long a, b, exp1, exp2, expB;

    // ---- 도우미 ----

    // FollowApiTest·ShareApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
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

    JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    String urlBody(String url) throws Exception { return json.writeValueAsString(Map.of("url", url)); }

    /** 주인(OWNER_LOGIN)이 경험에 링크를 붙인다. */
    ResultActions link(long experience, String url) throws Exception {
        return send(OWNER_LOGIN, post("/api/experiences/{id}/github-links", experience), urlBody(url));
    }

    JsonNode linkOk(long experience, String url) throws Exception { return body(link(experience, url).andExpect(status().isCreated())); }

    long newUser(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "이름", nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long newExperience(long owner, String doneDate, String task) {
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,?,'PROJECT',?)", owner, java.sql.Date.valueOf(doneDate), task);
        return db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
    }

    void tag(long experience, long competency, int level) {
        db.update("INSERT INTO experience_competency (experience_id,competency_id,level) VALUES (?,?,?)", experience, competency, level);
    }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    int links(long experience) { return count("SELECT COUNT(*) FROM evidence_link WHERE experience_id=?", experience); }

    Set<String> keysOf(JsonNode node) {
        Set<String> keys = new TreeSet<>();
        node.propertyNames().forEach(keys::add);
        return keys;
    }

    @BeforeEach void data() {
        a = newUser(OWNER_LOGIN, "링크주인");
        b = newUser(OTHER_LOGIN, "다른닉");
        exp1 = newExperience(a, "2026-11-02", "회원 API 만들기");
        exp2 = newExperience(a, "2026-11-03", "주문 조회 쿼리 튜닝");
        tag(exp1, 1, 2);
        tag(exp1, 4, 1);
        tag(exp2, 1, 1);
        tag(exp2, 2, 2);
        expB = newExperience(b, "2026-11-04", "B 의 경험");
        tag(expB, 1, 2);
    }

    // ================= 붙이기·목록 =================

    @Test void 붙이기는_201과_링크_한_건을_주고_키는_정해진_여섯_개뿐이다() throws Exception {
        JsonNode repo = linkOk(exp1, REPO);
        assertThat(keysOf(repo)).isEqualTo(ITEM_KEYS);
        assertThat(repo.get("id").asLong()).isPositive();
        assertThat(repo.get("kind").asString()).isEqualTo("REPO");
        assertThat(repo.get("owner").asString()).isEqualTo("octo");
        assertThat(repo.get("repo").asString()).isEqualTo("hello");
        assertThat(repo.get("number").isNull()).isTrue();
        assertThat(repo.get("url").asString()).isEqualTo(REPO);

        JsonNode pr = linkOk(exp1, PR);
        assertThat(pr.get("kind").asString()).isEqualTo("PR");
        assertThat(pr.get("number").asInt()).isEqualTo(12);
        assertThat(pr.get("url").asString()).isEqualTo(PR);

        // DB: 정규화한 주소와 분해한 칸, 주인
        Map<String, Object> row = db.queryForMap("SELECT * FROM evidence_link WHERE id=?", pr.get("id").asLong());
        assertThat(row.get("EXPERIENCE_ID")).isEqualTo(exp1);
        assertThat(row.get("USER_ID")).isEqualTo(a);
        assertThat(row.get("KIND")).isEqualTo("PR");
        assertThat(row.get("URL")).isEqualTo(PR);
        assertThat(row.get("OWNER")).isEqualTo("octo");
        assertThat(row.get("REPO")).isEqualTo("hello");
        assertThat(((Number) row.get("PR_NUMBER")).intValue()).isEqualTo(12);
        assertThat(row.get("CREATED_AT")).isNotNull();
    }

    @Test void 목록은_붙인_순서이고_다른_경험의_링크는_없고_링크가_없으면_빈_배열() throws Exception {
        read(OWNER_LOGIN, "/api/experiences/{id}/github-links", exp1).andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(0)));
        linkOk(exp1, REPO);
        linkOk(exp1, PR);
        linkOk(exp2, "https://github.com/octo/other");
        String text = read(OWNER_LOGIN, "/api/experiences/{id}/github-links", exp1).andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(2))).andReturn().getResponse().getContentAsString();
        assertThat(JsonPath.<List<String>>read(text, "$.items[*].url")).containsExactly(REPO, PR);
        assertThat(JsonPath.<List<String>>read(text, "$.items[*].kind")).containsExactly("REPO", "PR");
        assertThat(keysOf(json.readTree(text))).isEqualTo(Set.of("items"));
        assertThat(keysOf(json.readTree(text).get("items").get(0))).isEqualTo(ITEM_KEYS);
        // 회원 id·경험 id·시각은 응답에 없다
        assertThat(text).doesNotContain("userId").doesNotContain("experienceId").doesNotContain("createdAt");
    }

    @Test void 내_링크_모음은_모든_경험의_링크를_경험과_함께_최근_순으로_주고_남의_링크는_없다() throws Exception {
        linkOk(exp1, REPO);
        linkOk(exp2, REPO);
        linkOk(exp2, PR);
        read(OWNER_LOGIN, "/api/github-links").andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(3)))
                .andExpect(jsonPath("$.items[0].url").value(PR)).andExpect(jsonPath("$.items[0].experienceId").value(exp2))
                .andExpect(jsonPath("$.items[0].experienceTitle").isNotEmpty())
                .andExpect(jsonPath("$.items[2].experienceId").value(exp1));
        read(OTHER_LOGIN, "/api/github-links").andExpect(status().isOk()).andExpect(jsonPath("$.items", hasSize(0)));
    }

    @Test void 주소는_정규화해서_저장한다() throws Exception {
        JsonNode created = linkOk(exp1, "  HTTPS://GitHub.com/octo/hello.git/?tab=readme#top \n");
        assertThat(created.get("url").asString()).isEqualTo(REPO);
        assertThat(db.queryForObject("SELECT url FROM evidence_link WHERE id=?", String.class, created.get("id").asLong())).isEqualTo(REPO);
    }

    // ================= 주소 규칙 (프런트와 같은 예시표) =================

    JsonNode cases() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/github-url-cases.json")) {
            return json.readTree(in);
        }
    }

    @Test void 예시표의_받는_주소는_모두_201과_표의_정규화_결과다() throws Exception {
        int checked = 0;
        for (JsonNode c : cases()) {
            if (!c.get("valid").asBoolean()) continue;
            long experience = newExperience(a, "2026-11-05", "표 확인 " + checked); // 같은 주소가 겹치지 않게 경험마다 하나씩
            JsonNode created = linkOk(experience, c.get("input").asString());
            assertThat(created.get("url").asString()).as(c.get("note").asString()).isEqualTo(c.get("url").asString());
            assertThat(created.get("kind").asString()).isEqualTo(c.get("kind").asString());
            assertThat(created.get("owner").asString()).isEqualTo(c.get("owner").asString());
            assertThat(created.get("repo").asString()).isEqualTo(c.get("repo").asString());
            assertThat(created.get("number").isNull() ? null : created.get("number").asInt())
                    .isEqualTo(c.get("number").isNull() ? null : c.get("number").asInt());
            checked++;
        }
        assertThat(checked).isGreaterThanOrEqualTo(20);
    }

    @Test void 예시표의_거부하는_주소는_모두_400이고_아무것도_저장되지_않는다() throws Exception {
        int checked = 0;
        for (JsonNode c : cases()) {
            if (c.get("valid").asBoolean() || c.get("input").isNull()) continue;
            String input = c.get("input").asString();
            // 공백뿐인 값은 형식 검사 앞의 필수값 검사에서 걸린다
            String code = input.strip().isEmpty() ? "VALIDATION_FAILED" : "INVALID_GITHUB_URL";
            link(exp1, input).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(code));
            checked++;
        }
        assertThat(checked).isGreaterThanOrEqualTo(50);
        assertThat(links(exp1)).isZero();
    }

    @Test void 주소가_없거나_비었거나_문자열이_아니면_400_VALIDATION_FAILED() throws Exception {
        for (String requestBody : List.of("{}", "{\"url\":null}", "{\"url\":\"\"}", "{\"url\":\"   \"}")) {
            send(OWNER_LOGIN, post("/api/experiences/{id}/github-links", exp1), requestBody)
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        }
        send(OWNER_LOGIN, post("/api/experiences/{id}/github-links", exp1), "{\"url\":{\"a\":1}}").andExpect(status().isBadRequest());
        assertThat(links(exp1)).isZero();
    }

    // ================= 권한 =================

    @Test void 남의_경험에는_붙일_수도_볼_수도_없고_404이며_없는_경험과_같다() throws Exception {
        link(expB, REPO).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        link(999_999, REPO).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        read(OWNER_LOGIN, "/api/experiences/{id}/github-links", expB).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
        read(OWNER_LOGIN, "/api/experiences/{id}/github-links", 999_999).andExpect(status().isNotFound());
        assertThat(links(expB)).isZero();
        // 주소 규칙에 안 맞는 값은 남의 경험이어도 400 이라 존재 여부를 알려 주지 않는다(주소만 보고 판단)
        link(expB, "not a url").andExpect(status().isBadRequest());
    }

    @Test void 남의_링크는_뗄_수_없고_404이며_링크는_그대로다() throws Exception {
        long mine = linkOk(exp1, REPO).get("id").asLong();
        send(OTHER_LOGIN, delete("/api/github-links/{id}", mine), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("GITHUB_LINK_NOT_FOUND"));
        send(OWNER_LOGIN, delete("/api/github-links/{id}", 999_999), null).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("GITHUB_LINK_NOT_FOUND"));
        assertThat(links(exp1)).isEqualTo(1);
    }

    @Test void 비회원은_401이고_CSRF가_없는_변경은_403() throws Exception {
        long mine = linkOk(exp1, REPO).get("id").asLong();
        mvc.perform(get("/api/experiences/{id}/github-links", exp1)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/experiences/{id}/github-links", exp1).with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(urlBody(PR)))
                .andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/github-links/{id}", mine).with(this::realCsrf)).andExpect(status().isUnauthorized());
        // 로그인했어도 CSRF 토큰이 없으면 막힌다
        mvc.perform(post("/api/experiences/{id}/github-links", exp1).with(user(OWNER_LOGIN)).contentType(MediaType.APPLICATION_JSON).content(urlBody(PR)))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/github-links/{id}", mine).with(user(OWNER_LOGIN))).andExpect(status().isForbidden());
        assertThat(links(exp1)).isEqualTo(1);
    }

    // ================= 떼기 =================

    @Test void 떼면_204이고_목록에서_사라지며_되풀이하면_404() throws Exception {
        long first = linkOk(exp1, REPO).get("id").asLong();
        long second = linkOk(exp1, PR).get("id").asLong();
        send(OWNER_LOGIN, delete("/api/github-links/{id}", first), null).andExpect(status().isNoContent());
        read(OWNER_LOGIN, "/api/experiences/{id}/github-links", exp1).andExpect(jsonPath("$.items", hasSize(1))).andExpect(jsonPath("$.items[0].id").value(second));
        send(OWNER_LOGIN, delete("/api/github-links/{id}", first), null).andExpect(status().isNotFound());
        // 뗀 링크는 다시 붙일 수 있다
        linkOk(exp1, REPO);
    }

    // ================= 중복·한도 =================

    @Test void 같은_주소는_모양이_달라도_409_ALREADY_LINKED이고_저장소와_PR은_다른_링크다() throws Exception {
        linkOk(exp1, REPO);
        for (String variant : List.of(REPO, REPO + "/", REPO + ".git", REPO + "?tab=readme", REPO + "#readme", "HTTPS://GITHUB.COM/octo/hello",
                "https://github.com/OCTO/Hello", " " + REPO + " ")) {
            link(exp1, variant).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_LINKED"));
        }
        assertThat(links(exp1)).isEqualTo(1);
        linkOk(exp1, PR); // 같은 저장소의 PR 은 다른 링크
        linkOk(exp1, "https://github.com/octo/hello/pull/13");
        link(exp1, PR + "/").andExpect(status().isConflict());
        // 다른 경험에는 같은 주소를 붙일 수 있다
        linkOk(exp2, REPO);
    }

    @Test void 경험당_10개까지이고_11번째는_409_LINK_LIMIT이며_중복이_먼저_걸리고_다른_경험은_영향이_없다() throws Exception {
        List<Long> ids = new ArrayList<>();
        for (int i = 0; i < 10; i++) ids.add(linkOk(exp1, "https://github.com/octo/repo" + i).get("id").asLong());
        link(exp1, "https://github.com/octo/repo10").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("LINK_LIMIT"));
        // 가득 찬 상태에서 이미 있는 주소를 또 붙이면 한도가 아니라 중복으로 알려 준다
        link(exp1, "https://github.com/octo/repo3").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_LINKED"));
        assertThat(links(exp1)).isEqualTo(10);
        linkOk(exp2, "https://github.com/octo/repo10"); // 한도는 경험 하나마다
        send(OWNER_LOGIN, delete("/api/github-links/{id}", ids.get(0)), null).andExpect(status().isNoContent());
        linkOk(exp1, "https://github.com/octo/repo10"); // 하나 떼면 다시 붙는다
        assertThat(links(exp1)).isEqualTo(10);
    }

    // ================= 삭제 연쇄 =================

    @Test void 경험을_지우면_그_경험의_링크만_지워진다() throws Exception {
        linkOk(exp1, REPO);
        linkOk(exp1, PR);
        linkOk(exp2, REPO);
        send(OWNER_LOGIN, delete("/api/experiences/{id}", exp1), null).andExpect(status().isNoContent());
        assertThat(links(exp1)).isZero();
        assertThat(links(exp2)).isEqualTo(1);
        read(OWNER_LOGIN, "/api/experiences/{id}/github-links", exp1).andExpect(status().isNotFound());
    }

    @Test void 탈퇴하면_링크가_지워지고_FK_오류가_없다() throws Exception {
        linkOk(exp1, REPO);
        linkOk(exp2, PR);
        long otherLink = body(send(OTHER_LOGIN, post("/api/experiences/{id}/github-links", expB), urlBody(REPO)).andExpect(status().isCreated())).get("id").asLong();
        withdrawals.withdraw(a, "password123");
        sqlSession.clearCache();
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=?", a)).isZero();
        assertThat(links(exp1) + links(exp2)).isZero();
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE id=?", otherLink)).isEqualTo(1);
    }

    // ================= 점수·AI·공유에 영향 없음 (결정 5번: 표시만) =================

    long analyze() throws Exception {
        db.update("INSERT INTO checkin (user_id,experience_id,job_role_id,reason,retry_intent,immersion,difficulty,done_date) VALUES (?,?,1,'DONE',4,3,'MEDIUM',?)",
                a, exp1, java.sql.Date.valueOf("2026-11-02"));
        return body(send(OWNER_LOGIN, post("/api/analyses"), PERIOD).andExpect(status().isCreated())).get("id").asLong();
    }

    String text(String path, Object... vars) throws Exception {
        sqlSession.clearCache();
        return read(OWNER_LOGIN, path, vars).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test void 링크를_붙여도_분석_점수와_근거와_경험_응답과_상태가_그대로다() throws Exception {
        long analysis = analyze();
        String analysisBefore = text("/api/analyses/{id}", analysis);
        String evidenceBefore = text("/api/analyses/{id}/roles/{role}/evidence", analysis, 1);
        String experienceBefore = text("/api/experiences/{id}", exp1);
        int revisionBefore = count("SELECT revision FROM experience WHERE id=?", exp1);
        Timestamp updatedBefore = db.queryForObject("SELECT updated_at FROM experience WHERE id=?", Timestamp.class, exp1);

        for (int i = 0; i < 5; i++) linkOk(exp1, "https://github.com/octo/repo" + i);
        linkOk(exp1, PR);

        assertThat(text("/api/analyses/{id}", analysis)).isEqualTo(analysisBefore);
        assertThat(JsonPath.<String>read(analysisBefore, "$.status")).isEqualTo("CURRENT"); // 오래됨(STALE)으로 바뀌지 않는다
        assertThat(text("/api/analyses/{id}/roles/{role}/evidence", analysis, 1)).isEqualTo(evidenceBefore);
        assertThat(text("/api/experiences/{id}", exp1)).isEqualTo(experienceBefore);
        assertThat(experienceBefore).doesNotContain("github");
        assertThat(count("SELECT revision FROM experience WHERE id=?", exp1)).isEqualTo(revisionBefore);
        assertThat(db.queryForObject("SELECT updated_at FROM experience WHERE id=?", Timestamp.class, exp1)).isEqualTo(updatedBefore);

        // 링크를 단 뒤 새로 분석해도 점수는 같다
        long second = analyze();
        assertThat(JsonPath.<Object>read(text("/api/analyses/{id}", second), "$.scores").toString())
                .isEqualTo(JsonPath.<Object>read(analysisBefore, "$.scores").toString());
    }

    @Test void 링크를_붙여도_공유_화면에는_나오지_않는다() throws Exception {
        long analysis = analyze();
        linkOk(exp1, "https://github.com/octo/secret-marker-repo");
        String shareBody = "{\"analysisId\":" + analysis + ",\"jobRoleId\":1,\"includeExperiences\":true,\"showNickname\":true,\"expiresInDays\":7}";
        String token = body(send(OWNER_LOGIN, post("/api/shares"), shareBody).andExpect(status().isCreated())).get("token").asString();
        String shared = mvc.perform(get("/api/shared/{token}", token)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(shared).doesNotContain("github").doesNotContain("secret-marker-repo");
    }

}
