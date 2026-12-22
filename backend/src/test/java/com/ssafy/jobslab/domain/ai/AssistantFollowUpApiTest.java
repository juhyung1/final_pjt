package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.util.HashMap;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 이어 묻는 챗봇 질문: 어떤 앞 질문을 보는지와 AI 입력에 무엇이 들어가는지. 직무 이름(백엔드·프론트엔드)만으로 확인한다. */
@SpringBootTest(properties = {"app.ai.assistant-enabled=true", "app.ai.api-key=test-key"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "follow-tester")
class AssistantFollowUpApiTest {
    static final String CARRIED = "앞 질문에 이어 묻는 조건";
    static final String GOOD = """
            {"status":"ANSWERED","claims":[{"text":"경험 기록에서 저장해요.","evidenceIds":["GUIDE-RECORD"]}]}
            """;
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @MockitoBean AiChatClient client;
    long me;
    long other;

    @BeforeEach void setup() {
        db.update("INSERT INTO app_setting (setting_key, setting_value) VALUES ('assistant.enabled','true')");
        me = user("follow-tester");
        other = user("follow-other");
        when(client.complete(anyString(), anyString())).thenReturn(new AiCompletion(GOOD, 80));
    }

    @Test void 앞_질문의_조건만_이어받고_글은_AI에_보내지_않는다() throws Exception {
        long first = done(me, "비밀표시 백엔드 공고는 몇 개야?");

        ask("신입은?", first - 1).andExpect(jsonPath("$.status").value("SUCCEEDED"))
                .andExpect(jsonPath("$.result.question").value("신입은?")); // 저장하는 질문은 회원이 쓴 그대로다

        String input = sentInput();
        assertThat(input).doesNotContain("비밀표시", "몇 개야");
        assertThat(question(input)).isEqualTo("신입은? (" + CARRIED + ": 신입이 지원할 수 있는(경력 무관 포함) 공개 공고 중 백엔드 직무 공고)");
        assertThat(input).contains("COUNT-ROLE-1");
    }

    @Test void 시작점을_보내지_않으면_이어받지_않는다() throws Exception {
        done(me, "백엔드 공고는 몇 개야?");
        ask("신입은?", null);
        assertThat(question(sentInput())).isEqualTo("신입은?");
    }

    @Test void 시작점과_그_앞의_질문은_보지_않는다() throws Exception {
        long old = done(me, "백엔드 공고는 몇 개야?");
        ask("신입은?", old);
        assertThat(question(sentInput())).isEqualTo("신입은?");
    }

    @Test void 다른_회원의_질문과_답을_받지_못한_질문은_보지_않는다() throws Exception {
        done(other, "백엔드 공고는 몇 개야?");
        job(me, "FAILED", "프론트엔드 공고는 몇 개야?", false);
        ask("신입은?", 0L);
        assertThat(question(sentInput())).isEqualTo("신입은?");
    }

    @Test void 최근_질문_세_개까지만_본다() throws Exception {
        done(me, "백엔드 공고는 몇 개야?");
        for (int i = 0; i < 3; i++) done(me, "신입은?");
        ask("경력은?", 0L);
        assertThat(question(sentInput())).isEqualTo("경력은?");
    }

    @Test void 읽을_수_없는_앞_대화가_있어도_답한다() throws Exception {
        long id = done(me, "백엔드 공고는 몇 개야?");
        db.update("UPDATE ai_result SET body='{깨진 JSON' WHERE ai_job_id=?", id);
        ask("신입은?", 0L).andExpect(jsonPath("$.status").value("SUCCEEDED"));
    }

    @Test void 시작점이_음수면_400이다() throws Exception {
        mvc.perform(request("신입은?", -1L)).andExpect(status().isBadRequest());
        verifyNoInteractions(client);
    }

    private String sentInput() {
        var input = ArgumentCaptor.forClass(String.class);
        verify(client).complete(anyString(), input.capture());
        return input.getValue();
    }

    private String question(String input) {
        JsonNode data = json.readTree(input.substring(input.indexOf('{'), input.lastIndexOf('}') + 1));
        return data.path("question").asString();
    }

    private ResultActions ask(String question, Long contextAfterId) throws Exception {
        return mvc.perform(request(question, contextAfterId)).andExpect(status().isAccepted());
    }

    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(String question, Long contextAfterId) {
        Map<String, Object> body = new HashMap<>(Map.of("feature", "ASSISTANT", "question", question));
        if (contextAfterId != null) body.put("contextAfterId", contextAfterId);
        return post("/api/ai-jobs").with(this::csrf).header("Idempotency-Key", java.util.UUID.randomUUID().toString())
                .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
    }

    private MockHttpServletRequest csrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private long user(String loginId) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','테스트',?)", loginId, loginId);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
    }

    private long done(long owner, String question) {
        return job(owner, "SUCCEEDED", question, true);
    }

    private long job(long owner, String status, String question, boolean validated) {
        db.update("INSERT INTO ai_job(owner_id,feature,status,idempotency_key) VALUES (?,'ASSISTANT',?,?)", owner, status,
                java.util.UUID.randomUUID().toString());
        long id = db.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
        db.update("INSERT INTO ai_result(ai_job_id,body,validated) VALUES (?,?,?)", id,
                "{\"status\":\"ANSWERED\",\"question\":\"" + question + "\",\"text\":\"답\",\"sources\":[]}", validated);
        return id;
    }
}
