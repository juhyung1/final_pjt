package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.UriComponentsBuilder;

import com.jayway.jsonpath.JsonPath;
import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.github.FakeGithubServer.Mode;
import com.ssafy.jobslab.domain.github.service.GithubOAuthService;
import com.ssafy.jobslab.domain.github.service.GithubOAuthService.PendingState;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import ch.qos.logback.core.read.ListAppender;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * JL16b GitHub 계정 연결 API (WD-01): 시작·콜백·상태·해제, 상태 값(state) 검사, 토큰 교환 실패, 다른 회원이 쓰는 계정, 탈퇴한 회원, 그리고
 * 토큰·인증 코드·클라이언트 비밀이 로그와 DB 어디에도 남지 않는다는 것.
 * GitHub 는 로컬의 가짜 서버(FakeGithubServer)로 바꿨다. 키·주소는 시험용 값이라 개발자 PC 의 .env 에 진짜 키가 있어도 실제 GitHub 로 가지 않는다.
 * 키가 없는 서버는 GithubConnectionNotConfiguredTest, 실제 커밋을 겹친 경합은 GithubConnectionConcurrencyTest 가 본다.
 * 모든 시나리오가 끝날 때마다 로그와 DB 를 훑어 비밀 값이 없는지 확인한다(@AfterEach).
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
class GithubConnectionApiTest {

    static final String LOGIN_A = "gh-user-a";
    static final String LOGIN_B = "gh-user-b";
    static final long TEN_MINUTES = GithubOAuthService.STATE_TTL_MILLIS;
    static final FakeGithubServer GITHUB = FakeGithubServer.shared();
    static final String MISMATCH = "/github?result=error&reason=STATE_MISMATCH";
    static final String EXCHANGE_FAILED = "/github?result=error&reason=EXCHANGE_FAILED";
    static final String CONNECTED = "/github?result=connected";

    @DynamicPropertySource
    static void githubProperties(DynamicPropertyRegistry registry) { FakeGithubServer.register(registry); }

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired PasswordEncoder encoder;
    @Autowired WithdrawalService withdrawals;

    long a, b;
    ListAppender<ILoggingEvent> logs;
    Level rootLevelBefore;
    /** 이 시나리오에서 로그·DB 에 있으면 안 되는 값: 토큰·코드·클라이언트 비밀과 시작할 때마다 받은 상태 값. */
    final Set<String> secrets = new HashSet<>(List.of(FakeGithubServer.TOKEN, FakeGithubServer.CODE, FakeGithubServer.CLIENT_SECRET));

    @BeforeEach void setUp() {
        GITHUB.reset();
        a = newUser(LOGIN_A, "가");
        b = newUser(LOGIN_B, "나");
        Logger root = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
        rootLevelBefore = root.getLevel();
        root.setLevel(Level.DEBUG); // 가능한 한 많은 로그를 모아 비밀 값이 새는지 본다
        logs = new ListAppender<>();
        logs.start();
        root.addAppender(logs);
    }

    @AfterEach void secretsNeverLeaked() {
        Logger root = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
        root.detachAppender(logs);
        root.setLevel(rootLevelBefore);
        List<String> lines = logs.list.stream()
                .map(e -> e.getFormattedMessage() + " " + (e.getThrowableProxy() == null ? "" : ThrowableProxyUtil.asString(e.getThrowableProxy()))).toList();
        // 모든 표의 모든 행을 글자로 펼쳐 비밀 값이 없는지 본다. (H2 의 SCRIPT 명령은 트랜잭션을 커밋해 롤백을 깨므로 쓰지 않는다.)
        List<String> dump = allRowsAsText();
        assertThat(dump).as("전체 훑기가 oauth_account 를 읽었는지").anyMatch(row -> row.equals("oauth_account:"));
        for (String secret : secrets) {
            assertThat(lines.stream().filter(line -> line.contains(secret)).map(line -> line.length() > 300 ? line.substring(0, 300) : line).toList())
                    .as("로그에 비밀 값이 있으면 안 된다: " + secret.substring(0, 6) + "…").isEmpty();
            assertThat(dump.stream().filter(row -> row.contains(secret)).toList()).as("DB 에 비밀 값이 있으면 안 된다: " + secret.substring(0, 6) + "…").isEmpty();
        }
    }

    /** "표이름:{칸=값…}" 한 줄씩(행이 없는 표는 "표이름:" 한 줄). 이 테스트의 트랜잭션 안에서 읽으므로 아직 커밋 전인 행도 보인다. */
    List<String> allRowsAsText() {
        List<String> rows = new ArrayList<>();
        for (String table : db.queryForList("SELECT table_name FROM information_schema.tables WHERE LOWER(table_schema)='public' AND table_type='BASE TABLE'", String.class)) {
            rows.add(table.toLowerCase() + ":"); // 표를 읽었다는 표시(행이 없어도 남는다)
            for (Map<String, Object> row : db.queryForList("SELECT * FROM " + table)) rows.add(table.toLowerCase() + ":" + row);
        }
        return rows;
    }

    // ---- 도우미 ----

    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception ex) { throw new IllegalStateException(ex); }
    }

    ResultActions send(String login, MockHttpServletRequestBuilder builder) throws Exception {
        return mvc.perform(builder.with(user(login)).with(this::realCsrf));
    }

    ResultActions read(String login, MockHttpSession session, String path, String... params) throws Exception {
        MockHttpServletRequestBuilder builder = get(path).with(user(login));
        if (session != null) builder.session(session);
        for (int i = 0; i < params.length; i += 2) builder.param(params[i], params[i + 1]);
        return mvc.perform(builder);
    }

    JsonNode body(ResultActions result) throws Exception { return json.readTree(result.andReturn().getResponse().getContentAsString()); }

    Set<String> keysOf(JsonNode node) { Set<String> keys = new TreeSet<>(); node.propertyNames().forEach(keys::add); return keys; }

    long newUser(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "이름", nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    int connectionsOf(long user) { return count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", user); }

    /** 연결을 시작해 승인 화면 주소에서 상태 값을 꺼낸다. */
    String startState(String login, MockHttpSession session) throws Exception {
        String url = body(send(login, post("/api/github/connection/start").session(session)).andExpect(status().isOk())).get("authorizeUrl").asString();
        String state = decoded(url, "state");
        secrets.add(state);
        return state;
    }

    static String decoded(String url, String name) {
        return URLDecoder.decode(UriComponentsBuilder.fromUriString(url).build().getQueryParams().getFirst(name), StandardCharsets.UTF_8);
    }

    ResultActions callback(String login, MockHttpSession session, String code, String state) throws Exception {
        return read(login, session, "/api/github/callback", "code", code, "state", state);
    }

    String locationOf(ResultActions result) throws Exception {
        MvcResult done = result.andExpect(status().isFound()).andReturn();
        return done.getResponse().getHeader("Location");
    }

    /** 시작 → 콜백. 이동 주소를 돌려준다. */
    String connect(String login, MockHttpSession session) throws Exception {
        String state = startState(login, session);
        return locationOf(callback(login, session, FakeGithubServer.CODE, state));
    }

    // ---- 상태 ----

    @Test void 연결이_없으면_connected_false와_configured만_온다() throws Exception {
        JsonNode status = body(read(LOGIN_A, null, "/api/github/connection").andExpect(status().isOk()));
        assertThat(keysOf(status)).containsExactly("configured", "connected");
        assertThat(status.get("configured").asBoolean()).isTrue();
        assertThat(status.get("connected").asBoolean()).isFalse();
    }

    @Test void 연결되면_공개_로그인_이름과_시각만_보이고_숫자_id는_안_보인다() throws Exception {
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(CONNECTED);
        JsonNode status = body(read(LOGIN_A, null, "/api/github/connection").andExpect(status().isOk()));
        assertThat(keysOf(status)).containsExactly("configured", "connected", "connectedAt", "login");
        assertThat(status.get("connected").asBoolean()).isTrue();
        assertThat(status.get("login").asString()).isEqualTo("octo-fake");
        assertThat(LocalDateTime.parse(status.get("connectedAt").asString())).isAfter(LocalDateTime.now().minusMinutes(5));
        assertThat(status.toString()).doesNotContain("4242");
    }

    @Test void 상태는_내_연결만_보여_준다() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        assertThat(body(read(LOGIN_B, null, "/api/github/connection").andExpect(status().isOk())).get("connected").asBoolean()).isFalse();
    }

    // ---- 시작 ----

    @Test void 시작하면_승인_화면_주소와_상태_값을_주고_세션에_둔다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        ResultActions started = send(LOGIN_A, post("/api/github/connection/start").session(session)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        JsonNode response = body(started);
        assertThat(keysOf(response)).containsExactly("authorizeUrl");
        String url = response.get("authorizeUrl").asString();
        URI uri = URI.create(url);
        assertThat(url).startsWith(GITHUB.baseUrl() + "/login/oauth/authorize?");
        assertThat(decoded(url, "client_id")).isEqualTo(FakeGithubServer.CLIENT_ID);
        assertThat(decoded(url, "redirect_uri")).isEqualTo(FakeGithubServer.REDIRECT_URI);
        assertThat(uri.getQuery()).as("권한 범위(scope)는 비운다").doesNotContain("scope");
        assertThat(url).as("클라이언트 비밀은 주소에 없다").doesNotContain(FakeGithubServer.CLIENT_SECRET);
        String state = decoded(url, "state");
        secrets.add(state);
        assertThat(Base64.getUrlDecoder().decode(state).length).as("128비트 이상").isGreaterThanOrEqualTo(16);
        Object pending = session.getAttribute(GithubOAuthService.SESSION_KEY);
        assertThat(pending).isInstanceOf(PendingState.class);
        assertThat(((PendingState) pending).state()).isEqualTo(state);
        assertThat(GITHUB.requestCount()).as("시작은 GitHub 를 부르지 않는다").isZero();
    }

    @Test void 시작할_때마다_다른_상태_값을_만든다() throws Exception {
        Set<String> states = new HashSet<>();
        for (int i = 0; i < 20; i++) states.add(startState(LOGIN_A, new MockHttpSession()));
        assertThat(states).hasSize(20);
    }

    @Test void 이미_연결돼_있으면_시작은_409() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        MockHttpSession session = new MockHttpSession();
        send(LOGIN_A, post("/api/github/connection/start").session(session)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("GITHUB_ALREADY_CONNECTED"));
        assertThat(session.getAttribute(GithubOAuthService.SESSION_KEY)).as("상태 값을 만들지 않는다").isNull();
    }

    // ---- 콜백: 성공 ----

    @Test void 승인하면_연결이_저장되고_상대_경로로_이동한다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        ResultActions result = callback(LOGIN_A, session, FakeGithubServer.CODE, state);
        result.andExpect(status().isFound()).andExpect(header().string("Location", CONNECTED))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
        assertThat(result.andReturn().getResponse().getContentAsString()).as("JSON 을 돌려주지 않는다").isEmpty();
        Map<String, Object> row = db.queryForMap("SELECT * FROM oauth_account WHERE user_id=?", a);
        assertThat(row).containsEntry("provider", "GITHUB").containsEntry("provider_user_id", "4242").containsEntry("provider_login", "octo-fake");
        assertThat(row.get("connected_at")).isNotNull();
        assertThat(session.getAttribute(GithubOAuthService.SESSION_KEY)).as("상태 값은 쓰고 나면 지운다").isNull();
    }

    @Test void 서버끼리의_교환에는_코드와_비밀과_설정된_콜백_주소를_보내고_계정은_토큰으로_읽는다() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        List<FakeGithubServer.Received> requests = GITHUB.requests();
        assertThat(requests).hasSize(2);
        FakeGithubServer.Received exchange = requests.get(0);
        assertThat(exchange.method()).isEqualTo("POST");
        assertThat(exchange.path()).isEqualTo("/login/oauth/access_token");
        assertThat(exchange.form()).containsEntry("client_id", FakeGithubServer.CLIENT_ID).containsEntry("client_secret", FakeGithubServer.CLIENT_SECRET)
                .containsEntry("code", FakeGithubServer.CODE).containsEntry("redirect_uri", FakeGithubServer.REDIRECT_URI);
        assertThat(exchange.headers().get("accept")).contains("application/json");
        FakeGithubServer.Received user = requests.get(1);
        assertThat(user.method()).isEqualTo("GET");
        assertThat(user.path()).isEqualTo("/user");
        assertThat(user.headers().get("authorization")).isEqualTo("Bearer " + FakeGithubServer.TOKEN);
    }

    @Test void 콜백_주소는_요청에서_받지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        locationOf(read(LOGIN_A, session, "/api/github/callback", "code", FakeGithubServer.CODE, "state", state, "redirect_uri", "https://evil.example/x"));
        assertThat(GITHUB.requests().get(0).form()).containsEntry("redirect_uri", FakeGithubServer.REDIRECT_URI);
    }

    // ---- 콜백: 상태 값 ----

    @Test void 상태_값_없이_부르면_STATE_MISMATCH이고_GitHub를_부르지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, "anything"))).isEqualTo(MISMATCH);
        assertThat(locationOf(read(LOGIN_A, session, "/api/github/callback", "code", FakeGithubServer.CODE))).isEqualTo(MISMATCH);
        assertThat(locationOf(read(LOGIN_A, null, "/api/github/callback"))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isZero();
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 세션의_상태_값과_다르면_STATE_MISMATCH이고_GitHub를_부르지_않으며_그_상태_값은_폐기된다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state + "x"))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isZero();
        assertThat(connectionsOf(a)).isZero();
        // 틀린 값을 한 번 보내면 진짜 값도 더는 쓸 수 없다
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isZero();
    }

    @Test void 빈_상태_값과_짧은_접두어도_거절한다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        startState(LOGIN_A, session);
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, ""))).isEqualTo(MISMATCH);
        session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state.substring(0, 10)))).isEqualTo(MISMATCH);
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 같은_상태_값을_다시_쓰면_STATE_MISMATCH이고_GitHub는_한_번만_불린다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(CONNECTED);
        int calls = GITHUB.requestCount();
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isEqualTo(calls);
        assertThat(connectionsOf(a)).isEqualTo(1);
    }

    @Test void 해제한_뒤_같은_상태_값을_다시_써도_연결되지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state));
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(MISMATCH);
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 열_분이_지난_상태_값은_STATE_MISMATCH() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        session.setAttribute(GithubOAuthService.SESSION_KEY, new PendingState(state, a, System.currentTimeMillis() - TEN_MINUTES - 1000));
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isZero();
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 열_분이_되기_직전의_상태_값은_아직_쓸_수_있다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        session.setAttribute(GithubOAuthService.SESSION_KEY, new PendingState(state, a, System.currentTimeMillis() - TEN_MINUTES + 3000));
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(CONNECTED);
    }

    @Test void 다른_사람이_만든_상태_값_콜백으로는_내_계정에_연결되지_않는다() throws Exception {
        // 공격자(B)가 자기 승인으로 받은 콜백 주소를 피해자(A)가 열게 하는 경우: 피해자 세션에는 공격자의 상태 값이 없다
        MockHttpSession attacker = new MockHttpSession();
        String attackerState = startState(LOGIN_B, attacker);
        MockHttpSession victim = new MockHttpSession();
        startState(LOGIN_A, victim);
        assertThat(locationOf(callback(LOGIN_A, victim, FakeGithubServer.CODE, attackerState))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isZero();
        assertThat(connectionsOf(a)).isZero();
        assertThat(connectionsOf(b)).isZero();
    }

    @Test void 같은_세션에서_다른_회원으로_다시_로그인하면_앞_회원의_상태_값은_누구에게도_연결되지_않는다() throws Exception {
        // 로그인은 세션 속성을 그대로 두므로(세션 번호만 바꾼다) A 가 시작한 상태 값이 B 의 세션에 남는다. 같은 세션 객체로 A 시작 → B 콜백을 흉내 낸다
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(callback(LOGIN_B, session, FakeGithubServer.CODE, state))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).as("GitHub 를 부르지 않는다").isZero();
        assertThat(connectionsOf(a)).as("시작한 A 에게도 연결되지 않는다").isZero();
        assertThat(connectionsOf(b)).as("B 에게 연결되면 안 된다").isZero();
        // 상태 값은 이 시도에서 지워졌다: A 로 다시 돌아와도 같은 값을 쓸 수 없다
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo(MISMATCH);
        assertThat(GITHUB.requestCount()).isZero();
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 같은_세션에서_로그인한_회원이_바뀌어도_새로_시작하면_그_회원에게_연결된다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        startState(LOGIN_A, session);
        assertThat(connect(LOGIN_B, session)).as("B 가 새로 시작하면 A 의 값을 덮어쓴다").isEqualTo(CONNECTED);
        assertThat(connectionsOf(a)).isZero();
        assertThat(connectionsOf(b)).isEqualTo(1);
    }

    // ---- 콜백: 거절·실패 ----

    @Test void 회원이_거절하면_denied이고_GitHub를_부르지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(read(LOGIN_A, session, "/api/github/callback", "error", "access_denied", "error_description", "The user has denied your application access.", "state", state)))
                .isEqualTo("/github?result=denied");
        assertThat(GITHUB.requestCount()).isZero();
        assertThat(connectionsOf(a)).isZero();
        assertThat(session.getAttribute(GithubOAuthService.SESSION_KEY)).isNull();
    }

    @Test void 거절이어도_상태_값이_틀리면_STATE_MISMATCH() throws Exception {
        MockHttpSession session = new MockHttpSession();
        startState(LOGIN_A, session);
        assertThat(locationOf(read(LOGIN_A, session, "/api/github/callback", "error", "access_denied", "state", "forged"))).isEqualTo(MISMATCH);
    }

    @Test void 다른_error_값은_EXCHANGE_FAILED() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(read(LOGIN_A, session, "/api/github/callback", "error", "application_suspended", "state", state))).isEqualTo(EXCHANGE_FAILED);
        assertThat(GITHUB.requestCount()).isZero();
    }

    @Test void 코드가_없으면_EXCHANGE_FAILED이고_GitHub를_부르지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(read(LOGIN_A, session, "/api/github/callback", "state", state))).isEqualTo(EXCHANGE_FAILED);
        assertThat(GITHUB.requestCount()).isZero();
    }

    @Test void 틀린_코드는_EXCHANGE_FAILED이고_연결도_상태_값도_남지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        assertThat(locationOf(callback(LOGIN_A, session, "wrong-code", state))).isEqualTo(EXCHANGE_FAILED);
        assertThat(connectionsOf(a)).isZero();
        assertThat(GITHUB.requestCount()).as("토큰 교환 한 번에서 멈춘다").isEqualTo(1);
        assertThat(session.getAttribute(GithubOAuthService.SESSION_KEY)).isNull();
        // 실패한 뒤 새로 시작하면 다시 연결할 수 있다
        assertThat(connect(LOGIN_A, session)).isEqualTo(CONNECTED);
    }

    @Test void 토큰_교환이_5xx이면_EXCHANGE_FAILED이고_로그에는_실패_종류만_남는다() throws Exception {
        GITHUB.tokenMode = Mode.HTTP_500;
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(EXCHANGE_FAILED);
        assertThat(connectionsOf(a)).isZero();
        assertThat(logs.list.stream().map(ILoggingEvent::getFormattedMessage)).anyMatch(message -> message.contains("GitHub 토큰 교환 실패: HTTP 500"));
    }

    @Test void 토큰_교환_응답이_JSON이_아니거나_토큰이_없으면_EXCHANGE_FAILED() throws Exception {
        GITHUB.tokenMode = Mode.GARBAGE;
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(EXCHANGE_FAILED);
        GITHUB.tokenMode = Mode.EMPTY_JSON;
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(EXCHANGE_FAILED);
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 토큰_교환이_제한_시간을_넘기면_기다리지_않고_EXCHANGE_FAILED() throws Exception {
        GITHUB.tokenMode = Mode.SLOW;
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        long started = System.nanoTime();
        String location = locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state));
        long elapsedMillis = (System.nanoTime() - started) / 1_000_000;
        assertThat(location).isEqualTo(EXCHANGE_FAILED);
        assertThat(elapsedMillis).as("가짜 서버는 " + FakeGithubServer.SLOW_MILLIS + "ms 뒤에 답한다. 제한 시간(400ms)에서 끊어야 한다").isLessThan(FakeGithubServer.SLOW_MILLIS);
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 계정_조회가_401_5xx이거나_제한_시간을_넘기거나_읽을_수_없으면_EXCHANGE_FAILED() throws Exception {
        for (Mode mode : List.of(Mode.HTTP_401, Mode.HTTP_500, Mode.SLOW, Mode.GARBAGE, Mode.EMPTY_JSON)) {
            GITHUB.userMode = mode;
            long started = System.nanoTime();
            assertThat(connect(LOGIN_A, new MockHttpSession())).as(mode.name()).isEqualTo(EXCHANGE_FAILED);
            if (mode == Mode.SLOW) assertThat((System.nanoTime() - started) / 1_000_000).as("계정 조회도 제한 시간에서 끊는다").isLessThan(FakeGithubServer.SLOW_MILLIS);
        }
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 본문을_중간에서_멈추는_응답도_호출_전체_제한에서_끊는다() throws Exception {
        GITHUB.tokenMode = Mode.SLOW_BODY;
        long started = System.nanoTime();
        assertThat(connect(LOGIN_A, new MockHttpSession())).as("토큰 교환").isEqualTo(EXCHANGE_FAILED);
        assertThat((System.nanoTime() - started) / 1_000_000).as("머리글은 바로 오지만 본문이 멈춘다. " + FakeGithubServer.SLOW_BODY_MILLIS + "ms 를 기다리면 안 된다")
                .isLessThan(FakeGithubServer.SLOW_BODY_MILLIS);
        GITHUB.tokenMode = Mode.OK;
        GITHUB.userMode = Mode.SLOW_BODY;
        started = System.nanoTime();
        assertThat(connect(LOGIN_A, new MockHttpSession())).as("계정 조회").isEqualTo(EXCHANGE_FAILED);
        assertThat((System.nanoTime() - started) / 1_000_000).isLessThan(FakeGithubServer.SLOW_BODY_MILLIS);
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 응답_없이_연결이_끊겨도_EXCHANGE_FAILED이고_로그에는_예외_이름만_남는다() throws Exception {
        GITHUB.tokenMode = Mode.DROP;
        assertThat(connect(LOGIN_A, new MockHttpSession())).as("토큰 교환").isEqualTo(EXCHANGE_FAILED);
        GITHUB.tokenMode = Mode.OK;
        GITHUB.userMode = Mode.DROP;
        assertThat(connect(LOGIN_A, new MockHttpSession())).as("계정 조회").isEqualTo(EXCHANGE_FAILED);
        assertThat(logs.list.stream().map(ILoggingEvent::getFormattedMessage).filter(message -> message.startsWith("GitHub 연결 실패")).toList())
                .as("예외 메시지(요청 주소 등이 들어갈 수 있다)는 쓰지 않고 이름만 남긴다").hasSize(2)
                .allMatch(message -> message.matches("GitHub 연결 실패: GitHub (토큰 교환|계정 조회) 실패: \\w+"));
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 다른_주소로_이동시키는_응답은_따라가지_않고_EXCHANGE_FAILED() throws Exception {
        GITHUB.userMode = Mode.REDIRECT;
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(EXCHANGE_FAILED);
        assertThat(GITHUB.requests()).as("토큰이 든 요청을 이동한 주소로 다시 보내지 않는다").noneMatch(r -> r.path().equals("/elsewhere"));
        GITHUB.reset();
        GITHUB.tokenMode = Mode.REDIRECT;
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(EXCHANGE_FAILED);
        assertThat(GITHUB.requests()).noneMatch(r -> r.path().equals("/elsewhere"));
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 계정_정보가_비정상이면_EXCHANGE_FAILED() throws Exception {
        for (String bad : List.of("{\"login\":\"octo\"}", "{\"id\":7}", "{\"id\":0,\"login\":\"octo\"}", "{\"id\":-3,\"login\":\"octo\"}", "{\"id\":7,\"login\":\"\"}",
                "{\"id\":7,\"login\":\"   \"}", "{\"id\":7,\"login\":\"" + "x".repeat(101) + "\"}", "{\"id\":\"abc\",\"login\":\"octo\"}", "[]",
                "{\"id\":1.5,\"login\":\"octo\"}", "{\"id\":7.0,\"login\":\"octo\"}", "{\"id\":\"123\",\"login\":\"octo\"}", "{\"id\":99999999999999999999,\"login\":\"octo\"}",
                "{\"id\":true,\"login\":\"octo\"}", "{\"id\":7,\"login\":123}")) {
            GITHUB.userBodyOverride = bad;
            assertThat(connect(LOGIN_A, new MockHttpSession())).as(bad).isEqualTo(EXCHANGE_FAILED);
        }
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 로그인_이름이_100자면_저장된다() throws Exception {
        GITHUB.userBodyOverride = "{\"id\":7,\"login\":\"" + "x".repeat(100) + "\"}";
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(CONNECTED);
    }

    // ---- 콜백: 계정 충돌 ----

    @Test void 다른_회원이_쓰는_GitHub_계정이면_ACCOUNT_IN_USE이고_양쪽_연결은_그대로다() throws Exception {
        assertThat(connect(LOGIN_B, new MockHttpSession())).isEqualTo(CONNECTED);
        Map<String, Object> before = db.queryForMap("SELECT * FROM oauth_account WHERE user_id=?", b);
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo("/github?result=error&reason=ACCOUNT_IN_USE");
        assertThat(connectionsOf(a)).isZero();
        assertThat(db.queryForMap("SELECT * FROM oauth_account WHERE user_id=?", b)).isEqualTo(before);
        assertThat(count("SELECT COUNT(*) FROM oauth_account")).isEqualTo(1);
    }

    @Test void 쓰던_회원이_해제하면_다른_회원이_그_계정을_연결할_수_있다() throws Exception {
        connect(LOGIN_B, new MockHttpSession());
        send(LOGIN_B, delete("/api/github/connection")).andExpect(status().isNoContent());
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(CONNECTED);
        assertThat(db.queryForObject("SELECT user_id FROM oauth_account WHERE provider_user_id='4242'", Long.class)).isEqualTo(a);
    }

    @Test void 이미_연결된_회원이_같은_계정으로_다시_승인하면_그대로_연결됨이고_행은_바뀌지_않는다() throws Exception {
        MockHttpSession first = new MockHttpSession();
        String state = startState(LOGIN_A, first);
        // 시작 뒤 다른 탭에서 먼저 연결이 끝난 경우를 흉내 낸다
        db.update("INSERT INTO oauth_account (user_id,provider,provider_user_id,provider_login,connected_at) VALUES (?,'GITHUB','4242','old-login',?)", a, Timestamp.valueOf("2026-12-01 09:00:00"));
        assertThat(locationOf(callback(LOGIN_A, first, FakeGithubServer.CODE, state))).isEqualTo(CONNECTED);
        assertThat(db.queryForMap("SELECT provider_login FROM oauth_account WHERE user_id=?", a)).containsEntry("provider_login", "old-login");
        assertThat(connectionsOf(a)).isEqualTo(1);
    }

    @Test void 이미_다른_계정에_연결된_회원의_승인은_ALREADY_CONNECTED이고_기존_연결을_바꾸지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        db.update("INSERT INTO oauth_account (user_id,provider,provider_user_id,provider_login,connected_at) VALUES (?,'GITHUB','111','first',?)", a, Timestamp.valueOf("2026-12-01 09:00:00"));
        assertThat(locationOf(callback(LOGIN_A, session, FakeGithubServer.CODE, state))).isEqualTo("/github?result=error&reason=ALREADY_CONNECTED");
        assertThat(db.queryForMap("SELECT provider_user_id, provider_login FROM oauth_account WHERE user_id=?", a)).containsEntry("provider_user_id", "111").containsEntry("provider_login", "first");
    }

    // ---- 해제 ----

    @Test void 해제하면_연결이_지워지고_204이며_다시_해제해도_204() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
        assertThat(connectionsOf(a)).isZero();
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
        assertThat(body(read(LOGIN_A, null, "/api/github/connection").andExpect(status().isOk())).get("connected").asBoolean()).isFalse();
    }

    @Test void 연결이_없어도_해제는_204() throws Exception {
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
    }

    @Test void 해제는_내_연결만_지운다() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        GITHUB.userId = 5151;
        connect(LOGIN_B, new MockHttpSession());
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
        assertThat(connectionsOf(a)).isZero();
        assertThat(connectionsOf(b)).isEqualTo(1);
    }

    @Test void 해제해도_붙여_둔_GitHub_링크는_남는다() throws Exception {
        db.update("INSERT INTO experience (user_id,done_date,type,task) VALUES (?,?,'PROJECT','링크 경험')", a, java.sql.Date.valueOf("2026-12-02"));
        long experience = db.queryForObject("SELECT MAX(id) FROM experience", Long.class);
        db.update("INSERT INTO evidence_link (experience_id,user_id,kind,url,owner,repo) VALUES (?,?,'REPO','https://github.com/octo/hello','octo','hello')", experience, a);
        connect(LOGIN_A, new MockHttpSession());
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=?", a)).isEqualTo(1);
    }

    @Test void 해제한_뒤_다른_계정으로_다시_연결할_수_있다() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isNoContent());
        GITHUB.userId = 777;
        GITHUB.login = "second-account";
        assertThat(connect(LOGIN_A, new MockHttpSession())).isEqualTo(CONNECTED);
        assertThat(db.queryForMap("SELECT provider_user_id, provider_login FROM oauth_account WHERE user_id=?", a)).containsEntry("provider_user_id", "777").containsEntry("provider_login", "second-account");
    }

    // ---- 탈퇴 ----

    @Test void 탈퇴하면_연결도_지워진다() throws Exception {
        connect(LOGIN_A, new MockHttpSession());
        withdrawals.withdraw(a, "password123");
        assertThat(connectionsOf(a)).isZero();
    }

    @Test void 탈퇴한_회원은_모든_요청이_401이고_연결이_생기지_않는다() throws Exception {
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        withdrawals.withdraw(a, "password123");
        read(LOGIN_A, null, "/api/github/connection").andExpect(status().isUnauthorized());
        send(LOGIN_A, post("/api/github/connection/start").session(session)).andExpect(status().isUnauthorized());
        callback(LOGIN_A, session, FakeGithubServer.CODE, state).andExpect(status().isUnauthorized());
        send(LOGIN_A, delete("/api/github/connection")).andExpect(status().isUnauthorized());
        assertThat(connectionsOf(a)).isZero();
        assertThat(GITHUB.requestCount()).isZero();
    }

    // ---- 로그인·CSRF ----

    @Test void 비회원은_네_엔드포인트_모두_401() throws Exception {
        mvc.perform(get("/api/github/connection")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/github/connection/start").with(this::realCsrf)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/github/callback").param("code", FakeGithubServer.CODE).param("state", "x")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/github/connection").with(this::realCsrf)).andExpect(status().isUnauthorized());
        assertThat(GITHUB.requestCount()).isZero();
    }

    @Test void CSRF_없는_시작과_해제는_403() throws Exception {
        mvc.perform(post("/api/github/connection/start").with(user(LOGIN_A))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/github/connection").with(user(LOGIN_A))).andExpect(status().isForbidden());
    }

    @Test void 콜백은_GET만_받는다() throws Exception {
        send(LOGIN_A, post("/api/github/callback").param("code", "x").param("state", "y")).andExpect(status().isMethodNotAllowed());
    }

    // ---- 비밀 값 ----

    @Test void 성공과_실패_응답의_본문과_헤더에도_토큰과_비밀이_없다() throws Exception {
        List<MvcResult> results = new ArrayList<>();
        MockHttpSession session = new MockHttpSession();
        String state = startState(LOGIN_A, session);
        results.add(callback(LOGIN_A, session, FakeGithubServer.CODE, state).andReturn());
        results.add(read(LOGIN_A, null, "/api/github/connection").andReturn());
        GITHUB.tokenMode = Mode.HTTP_500;
        MockHttpSession other = new MockHttpSession();
        String otherState = startState(LOGIN_B, other);
        results.add(callback(LOGIN_B, other, FakeGithubServer.CODE, otherState).andReturn());
        for (MvcResult result : results) {
            String all = result.getResponse().getContentAsString() + result.getResponse().getHeaderNames().stream().map(n -> n + "=" + result.getResponse().getHeaders(n)).toList();
            for (String secret : List.of(FakeGithubServer.TOKEN, FakeGithubServer.CODE, FakeGithubServer.CLIENT_SECRET)) assertThat(all).doesNotContain(secret);
        }
        assertThat(JsonPath.<String>read(results.get(1).getResponse().getContentAsString(), "$.login")).isEqualTo("octo-fake");
    }

}
