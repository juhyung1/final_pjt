package com.ssafy.jobslab.domain.ai;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.nullValue;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.client.ai.AiChatClient;

/** 챗봇 최근 대화 목록. 스위치와 AI 키를 켜지 않은 기본 설정에서 돈다(본인 기록 조회는 되어야 한다). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "history-tester")
class AssistantHistoryApiTest {
    static final String URL = "/api/assistant/history";
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @MockitoBean AiChatClient client;
    long me;
    long other;

    @BeforeEach void setup() {
        me = user("history-tester");
        other = user("history-other");
    }

    @Test void 본인의_완료한_대화만_최신순으로_준다() throws Exception {
        long first = done(me, "첫 질문");
        done(other, "남의 질문");
        job(me, "ASSISTANT", "FAILED", "{\"question\":\"실패\"}", false);
        job(me, "ASSISTANT", "RUNNING", "{\"question\":\"진행\"}", false);
        job(me, "ASSISTANT", "PENDING", "{\"question\":\"대기\"}", false);
        job(me, "ASSISTANT", "SUCCEEDED", "{\"question\":\"검증 안 됨\"}", false);
        job(me, "BRIEFING", "SUCCEEDED", "{\"question\":\"브리핑\"}", true);
        long last = done(me, "마지막 질문");
        long running = job(me, "ASSISTANT", "RUNNING", "{\"question\":\"새 진행\"}", false);
        job(other, "ASSISTANT", "RUNNING", "{\"question\":\"남의 진행\"}", false);

        history("").andExpect(jsonPath("$.items[*].jobId", contains((int) last, (int) first)))
                .andExpect(jsonPath("$.items[0].result.question").value("마지막 질문"))
                .andExpect(jsonPath("$.items[0].result.status").value("ANSWERED"))
                .andExpect(jsonPath("$.hasMore").value(false))
                .andExpect(jsonPath("$.latestJobId").value(running));
    }

    @Test void 결과는_작업_조회의_result와_같다() throws Exception {
        long id = done(me, "경험은 어디에?");
        String body = mvc.perform(get("/api/ai-jobs/" + id)).andReturn().getResponse().getContentAsString();
        String result = body.substring(body.indexOf("\"result\":") + 9, body.indexOf(",\"error\""));
        history("").andExpect(content().json("{\"items\":[{\"jobId\":" + id + ",\"result\":" + result + "}]}"));
    }

    @Test void size와_beforeId와_afterId로_나눠_읽는다() throws Exception {
        long a = done(me, "1"), b = done(me, "2"), c = done(me, "3"), d = done(me, "4");

        history("?size=2").andExpect(jsonPath("$.items[*].jobId", contains((int) d, (int) c)))
                .andExpect(jsonPath("$.hasMore").value(true));
        history("?size=2&beforeId=" + c).andExpect(jsonPath("$.items[*].jobId", contains((int) b, (int) a)))
                .andExpect(jsonPath("$.hasMore").value(false));
        history("?afterId=" + b).andExpect(jsonPath("$.items[*].jobId", contains((int) d, (int) c)))
                .andExpect(jsonPath("$.hasMore").value(true)); // afterId 와 상관없이 더 오래된 대화가 있다
        history("?afterId=" + a + "&beforeId=" + d).andExpect(jsonPath("$.items[*].jobId", contains((int) c, (int) b)));
    }

    @Test void 대화가_없으면_빈_목록이다() throws Exception {
        history("").andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.hasMore").value(false))
                .andExpect(jsonPath("$.latestJobId").value(nullValue()));
    }

    @Test void 준_항목이_없으면_요청한_범위_아래를_보고_hasMore를_정한다() throws Exception {
        long only = done(me, "하나");

        history("?afterId=" + only).andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.hasMore").value(true))
                .andExpect(jsonPath("$.latestJobId").value(only));
        history("?beforeId=" + only).andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.hasMore").value(false));
        history("?afterId=" + (only - 1) + "&beforeId=" + only).andExpect(jsonPath("$.hasMore").value(false));
        history("?afterId=" + only + "&beforeId=" + (only + 1)).andExpect(jsonPath("$.items").isEmpty())
                .andExpect(jsonPath("$.hasMore").value(true)); // beforeId 가 있으면 그보다 작은 것을 본다
    }

    @Test void 읽을_수_없는_행은_빼고_나머지를_준다() throws Exception {
        long good = done(me, "정상");
        job(me, "ASSISTANT", "SUCCEEDED", "{깨진 JSON", true);
        history("").andExpect(jsonPath("$.items[*].jobId", contains((int) good)));
    }

    @Test void size가_범위를_벗어나면_400이다() throws Exception {
        for (String size : new String[] {"0", "21", "-1"}) {
            mvc.perform(get(URL + "?size=" + size)).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        }
        history("?size=1");
        history("?size=20");
        mvc.perform(get(URL + "?beforeId=abc")).andExpect(status().isBadRequest());
    }

    @Test @WithAnonymousUser void 비회원은_401이다() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
    }

    private ResultActions history(String query) throws Exception {
        return mvc.perform(get(URL + query)).andExpect(status().isOk());
    }

    private long user(String loginId) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','테스트',?)", loginId, loginId);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, loginId);
    }

    private long done(long owner, String question) {
        return job(owner, "ASSISTANT", "SUCCEEDED",
                "{\"status\":\"ANSWERED\",\"question\":\"" + question + "\",\"text\":\"답\",\"sources\":[]}", true);
    }

    private long job(long owner, String feature, String status, String body, boolean validated) {
        db.update("INSERT INTO ai_job(owner_id,feature,status,idempotency_key) VALUES (?,?,?,?)", owner, feature, status,
                java.util.UUID.randomUUID().toString());
        long id = db.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
        db.update("INSERT INTO ai_result(ai_job_id,body,validated) VALUES (?,?,?)", id, body, validated);
        return id;
    }
}
