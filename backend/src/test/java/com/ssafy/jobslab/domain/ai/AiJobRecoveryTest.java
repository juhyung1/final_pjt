package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.domain.ai.service.AiJobRecovery;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;

import tools.jackson.databind.ObjectMapper;

/**
 * 서버 재시작 때 멈춘 AI 작업 정리 (AiJobRecovery). 테스트 설정은 시작 때 정리를 끄고(app.ai.recover-on-startup=false),
 * 이 테스트가 recover 를 직접 부른다. 알림(AFTER_COMMIT)이 돌려면 진짜 커밋이 있어야 하므로 @Transactional 을 붙이지 않고,
 * 만든 행은 매번 지운다. 모델은 가짜(AiChatClient)라 실제 GMS 를 부르지 않는다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiJobRecoveryTest {

	static final String R1 = "{\"question\":\"지원 동기를 쓰세요\",\"limit\":200,\"text\":\"저는 회원 API 를 만들었습니다. 장애를 99% 줄였습니다.\"}";

	@Autowired MockMvc mockMvc;
	@Autowired JdbcTemplate jdbc;
	@Autowired ObjectMapper objectMapper;
	@Autowired AiJobRecovery recovery;
	@Autowired AiJobMapper aiJobMapper;
	@MockitoBean AiChatClient aiChatClient;

	String login;
	long owner;
	long posting;
	long reqRequired;
	long e1;

	@BeforeEach
	void setUp() {
		login = "recovery-" + UUID.randomUUID();
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', 'ai', 'ai')", login);
		owner = jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, login);
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, '2026-11-02', 'PROJECT', '회원 API 만들기 3개월')", owner);
		e1 = jdbc.queryForObject("SELECT MAX(id) FROM experience WHERE user_id = ?", Long.class, owner);
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 2)", e1);
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body)"
				+ " VALUES ('MANUAL', '재시작 정리 테스트 공고', '테스트', 1, 'ANY', '본문')");
		posting = jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, 1, 'REQUIRED', 'Spring Boot 로 API 를 개발해 본 분', 'AI', 'APPROVED')", posting);
		reqRequired = jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement WHERE posting_id = ?", Long.class, posting);
	}

	@AfterEach
	void cleanup() {
		jdbc.update("DELETE FROM notification WHERE user_id = ?", owner);
		jdbc.update("DELETE FROM ai_result WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id = ?)", owner);
		jdbc.update("DELETE FROM ai_call_log WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id = ?)", owner);
		jdbc.update("DELETE FROM ai_job WHERE owner_id = ?", owner);
		jdbc.update("DELETE FROM posting_requirement WHERE posting_id = ?", posting);
		jdbc.update("DELETE FROM job_posting WHERE id = ?", posting);
		jdbc.update("DELETE FROM experience_competency WHERE experience_id = ?", e1);
		jdbc.update("DELETE FROM experience WHERE user_id = ?", owner);
		jdbc.update("DELETE FROM users WHERE id = ?", owner);
	}

	@Test
	void 멈춘_PENDING_RUNNING_은_FAILED_가_되고_오류와_실패_알림이_남는다() throws Exception {
		long pending = insertJob("BRIEFING", "PENDING", LocalDateTime.now().minusMinutes(5));
		long running = insertJob("EXTRACT", "RUNNING", LocalDateTime.now().minusMinutes(5));

		List<Long> recovered = recovery.recover(aiJobMapper.findMaxJobId());

		assertThat(recovered).contains(pending, running);
		for (long id : List.of(pending, running)) {
			assertThat(statusOf(id)).isEqualTo("FAILED");
			mockMvc.perform(get("/api/ai-jobs/" + id).with(user(login)))
					.andExpect(status().isOk())
					.andExpect(jsonPath("$.status").value("FAILED"))
					.andExpect(jsonPath("$.error.code").value("AI_JOB_INTERRUPTED"))
					.andExpect(jsonPath("$.error.message").value("서버가 다시 시작되어 AI 작업이 멈췄어요. 다시 시도해 주세요."));
			assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id = ? AND type = 'AI_JOB_FAILED'"
					+ " AND target_id = ?", Integer.class, owner, id)).isEqualTo(1);
		}
	}

	@Test
	void SUCCEEDED_FAILED_작업과_기준_시각_뒤에_만든_작업은_그대로_둔다() {
		LocalDateTime past = LocalDateTime.now().minusMinutes(5);
		long succeeded = insertJob("BRIEFING", "SUCCEEDED", past);
		long failed = insertJob("BRIEFING", "FAILED", past);
		long oldPending = insertJob("BRIEFING", "PENDING", past);
		long cutoff = aiJobMapper.findMaxJobId();
		// 기준을 잡은 뒤에 만든 작업(서버가 뜬 뒤 들어온 요청)
		long laterPending = insertJob("BRIEFING", "PENDING", past);
		long laterRunning = insertJob("BRIEFING", "RUNNING", past);

		List<Long> recovered = recovery.recover(cutoff);

		assertThat(recovered).contains(oldPending).doesNotContain(succeeded, failed, laterPending, laterRunning);
		assertThat(statusOf(succeeded)).isEqualTo("SUCCEEDED");
		assertThat(statusOf(failed)).isEqualTo("FAILED");
		assertThat(statusOf(laterPending)).isEqualTo("PENDING");
		assertThat(statusOf(laterRunning)).isEqualTo("RUNNING");
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id IN (?, ?, ?, ?)", Integer.class,
				succeeded, failed, laterPending, laterRunning)).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id = ? AND target_id IN (?, ?, ?, ?)",
				Integer.class, owner, succeeded, failed, laterPending, laterRunning)).isZero();
	}

	@Test
	void 정리한_자소서_작업은_입력이_남아_retry_로_다시_성공한다() throws Exception {
		// 모델이 근거 없는 답을 줘서 FAILED 가 된 첨삭: 입력이 ai_result(validated=false)에 남는다
		answer(badReview());
		long jobId = id(review("k1").andExpect(jsonPath("$.status").value("FAILED")));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ? AND validated = FALSE", Long.class, jobId))
				.isEqualTo(1L);
		// 서버가 멈춘 채 남은 RUNNING 으로 돌려 놓고 정리한다
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", jobId);

		assertThat(recovery.recover(aiJobMapper.findMaxJobId())).contains(jobId);

		mockMvc.perform(get("/api/ai-jobs/" + jobId).with(user(login)))
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_JOB_INTERRUPTED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ? AND validated = FALSE", Long.class, jobId))
				.isEqualTo(1L);

		answer(goodReview());
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(user(login)).with(this::realCsrf))
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.answers[0].claims.length()").value(1));
	}

	@Test
	void 정리할_작업이_없으면_빈_목록이다() {
		assertThat(recovery.recover(0)).isEmpty();
	}

	// ---- 도우미 ----

	long insertJob(String feature, String status, LocalDateTime createdAt) {
		jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key, created_at) VALUES (?, ?, ?, ?, ?)",
				owner, feature, status, owner + ":" + UUID.randomUUID(), createdAt);
		return jdbc.queryForObject("SELECT MAX(id) FROM ai_job WHERE owner_id = ?", Long.class, owner);
	}

	String statusOf(long jobId) {
		return jdbc.queryForObject("SELECT status FROM ai_job WHERE id = ?", String.class, jobId);
	}

	String goodReview() {
		return """
				{"diagnosis": [{"no": 1, "questionType": "OTHER", "material": null, "checks": {"ANSWER": {"status": "GOOD", "quote": null, "comment": "글에 있습니다.", "question": null},
				   "SITUATION": {"status": "GOOD", "quote": null, "comment": "글에 있습니다.", "question": null},
				   "ACTION": {"status": "GOOD", "quote": null, "comment": "글에 있습니다.", "question": null},
				   "RESULT": {"status": "GOOD", "quote": null, "comment": "글에 있습니다.", "question": null},
				   "LEARNING": {"status": "GOOD", "quote": null, "comment": "글에 있습니다.", "question": null}}}],
				 "missingNotes": [{"requirementId": "REQ-%d", "text": "회원 API 경험으로 보여 주세요."}],
				 "unsupportedClaims": [{"no": 1, "quote": "장애를 99%% 줄였습니다.", "reason": "경험 기록에 성과가 없습니다.",
				   "experienceIds": ["EXP-%d"]}],
				 "suggestions": [{"no": 1, "quote": "저는 회원 API 를 만들었습니다.", "text": "성과를 경험 기록과 맞춰 주세요."}]}""".formatted(reqRequired, e1);
	}

	String badReview() {
		return goodReview().replace("\"diagnosis\"", "\"none\"");
	}

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(content, 200));
		when(aiChatClient.complete(anyString(), anyString(), anyInt())).thenReturn(new AiCompletion(content, 200));
		when(aiChatClient.complete(anyString(), anyString(), anyString(), anyDouble(), anyInt())).thenReturn(new AiCompletion(content, 200));
	}

	ResultActions review(String key) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs").with(user(login)).with(this::realCsrf).header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"feature\":\"COVER_REVIEW\",\"postingId\":" + posting + ",\"questions\":[" + R1 + "]}"));
	}

	MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
		try {
			jakarta.servlet.http.Cookie token = mockMvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
			request.setCookies(token);
			request.addHeader("X-XSRF-TOKEN", token.getValue());
			return request;
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	long id(ResultActions result) throws Exception {
		return objectMapper.readTree(result.andReturn().getResponse().getContentAsString()).get("id").asLong();
	}
}
