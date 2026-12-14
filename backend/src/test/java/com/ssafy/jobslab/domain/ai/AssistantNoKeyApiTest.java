package com.ssafy.jobslab.domain.ai;

import static org.mockito.Mockito.verifyNoInteractions;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import com.ssafy.jobslab.global.client.ai.AiChatClient;

@SpringBootTest(properties = {"app.ai.assistant-enabled=true", "app.ai.api-key="})
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "nokey-assistant-tester")
class AssistantNoKeyApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @MockitoBean AiChatClient client;

    @Test void 키가_없으면_스위치가_켜져_있어도_설정은_false이고_요청은_503이다() throws Exception {
        db.update("INSERT INTO app_setting (setting_key, setting_value) VALUES ('assistant.enabled','true')");
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES ('nokey-assistant-tester','x','테스트','테스트')");
        mvc.perform(get("/api/assistant/config")).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
        var token=mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
        mvc.perform(post("/api/ai-jobs").cookie(token).header("X-XSRF-TOKEN",token.getValue())
                .contentType(MediaType.APPLICATION_JSON).content("{\"feature\":\"ASSISTANT\",\"question\":\"직무 정보\"}"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("ASSISTANT_NOT_READY"));
        verifyNoInteractions(client);
        org.assertj.core.api.Assertions.assertThat(db.queryForObject("SELECT COUNT(*) FROM ai_job WHERE feature='ASSISTANT'",Long.class)).isZero();
    }
}
