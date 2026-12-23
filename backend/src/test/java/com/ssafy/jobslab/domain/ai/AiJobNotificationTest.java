package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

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

import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;
import com.ssafy.jobslab.global.client.ai.AiClientException;

import tools.jackson.databind.ObjectMapper;

/**
 * AI 작업 끝 알림 (WD-06 후속): 작업이 SUCCEEDED·FAILED 로 끝나면 주인에게 알림이 한 번 생긴다.
 * 테스트 설정은 작업을 요청 스레드에서 바로 실행한다(app.ai.async=false). AFTER_COMMIT 이 돌려면 진짜 커밋이 있어야 하므로
 * AiJobApiTest 와 달리 @Transactional 을 붙이지 않고, 회원은 매번 새로 만들어 알림 행을 그 회원 id 로만 센다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiJobNotificationTest {

	@Autowired MockMvc mockMvc;
	@Autowired JdbcTemplate jdbc;
	@Autowired ObjectMapper objectMapper;
	@MockitoBean AiChatClient aiChatClient;

	String login;
	long owner;
	long e1;
	long checkin;
	long snapshotId;

	@BeforeEach
	void setUp() throws Exception {
		login = "wd06-ai-" + UUID.randomUUID();
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', 'ai', 'ai')", login);
		owner = jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, login);
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, '2026-11-02', 'PROJECT', '회원 API 만들기')", owner);
		e1 = jdbc.queryForObject("SELECT MAX(id) FROM experience WHERE user_id = ?", Long.class, owner);
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 2)", e1);
		jdbc.update("INSERT INTO checkin (user_id, experience_id, job_role_id, reason, retry_intent, immersion, done_date)"
				+ " VALUES (?, ?, 1, '재미있었다', 4, 4, '2026-11-02')", owner, e1);
		checkin = jdbc.queryForObject("SELECT MAX(id) FROM checkin WHERE user_id = ?", Long.class, owner);
		snapshotId = id(mockMvc.perform(post("/api/analyses").with(user(login)).with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}")));
	}

	/** 커밋된 행이 남으면 작업 수·분석 수를 전역으로 세는 다른 테스트가 깨진다. 이 회원의 행을 모두 지운다. */
	@AfterEach
	void cleanup() {
		jdbc.update("DELETE FROM notification WHERE user_id = ?", owner);
		jdbc.update("DELETE FROM ai_result WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id = ?)", owner);
		jdbc.update("DELETE FROM ai_call_log WHERE ai_job_id IN (SELECT id FROM ai_job WHERE owner_id = ?)", owner);
		jdbc.update("DELETE FROM ai_job WHERE owner_id = ?", owner);
		jdbc.update("DELETE FROM analysis_score WHERE snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id = ?)", owner);
		jdbc.update("DELETE FROM analysis_evidence WHERE snapshot_id IN (SELECT id FROM analysis_snapshot WHERE user_id = ?)", owner);
		jdbc.update("DELETE FROM analysis_snapshot WHERE user_id = ?", owner);
		jdbc.update("DELETE FROM checkin WHERE user_id = ?", owner);
		jdbc.update("DELETE FROM experience_competency WHERE experience_id IN (SELECT id FROM experience WHERE user_id = ?)", owner);
		jdbc.update("DELETE FROM experience WHERE user_id = ?", owner);
		jdbc.update("DELETE FROM users WHERE id = ?", owner);
	}

	@Test
	void 작업이_성공하면_주인에게_AI_JOB_SUCCEEDED_알림이_한_건_생기고_그때_결과를_읽을_수_있다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(good(), 150));

		long jobId = id(requestBriefing("k1"));

		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isEqualTo(1);
		assertThat(received(NotificationType.AI_JOB_FAILED)).isZero();
		var row = jdbc.queryForMap("SELECT target_type,target_id,actor_id,message FROM notification WHERE user_id = ? AND type = 'AI_JOB_SUCCEEDED'", owner);
		assertThat(row.get("message")).isEqualTo("직무 분석 브리핑 결과가 준비됐어요.");
		assertThat(row.get("target_type")).isEqualTo("AI_JOB");
		assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(jobId);
		assertThat(row.get("actor_id")).isNull();
		// 알림이 보였다면 상태와 결과는 이미 커밋돼 있다.
		mockMvc.perform(get("/api/ai-jobs/" + jobId).with(user(login)))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.summary").exists());
	}

	@Test
	void 첫_응답이_틀리고_다시_불러_성공해도_알림은_성공_한_건이다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString()))
				.thenReturn(new AiCompletion(bad(), 100), new AiCompletion(good(), 120));

		requestBriefing("k1");

		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isEqualTo(1);
		assertThat(received(NotificationType.AI_JOB_FAILED)).isZero();
	}

	@Test
	void 끝까지_근거_검증에_실패하면_FAILED_알림이_한_건이다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(bad(), 100));

		long jobId = id(requestBriefing("k1"));

		assertThat(received(NotificationType.AI_JOB_FAILED)).isEqualTo(1); // 재시도 한 번은 알리지 않고 최종 실패만 알린다
		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isZero();
		assertThat(jdbc.queryForObject("SELECT target_id FROM notification WHERE user_id = ? AND type = 'AI_JOB_FAILED'", Long.class, owner))
				.isEqualTo(jobId);
		assertThat(jdbc.queryForObject("SELECT message FROM notification WHERE user_id = ? AND type = 'AI_JOB_FAILED'", String.class, owner))
				.isEqualTo("직무 분석 브리핑 작업이 실패했어요. 다시 시도해 주세요.");
	}

	@Test
	void 호출_실패로_FAILED_가_된_작업을_retry_로_성공시키면_실패_한_건_성공_한_건이다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString()))
				.thenThrow(new AiClientException("AI_UNAVAILABLE", "x"))
				.thenReturn(new AiCompletion(good(), 100));

		long jobId = id(requestBriefing("k1"));
		assertThat(received(NotificationType.AI_JOB_FAILED)).isEqualTo(1);
		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isZero();

		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(user(login)).with(this::realCsrf));

		assertThat(received(NotificationType.AI_JOB_FAILED)).isEqualTo(1);
		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isEqualTo(1);
	}

	@Test
	void AI_호출_중에_중단하면_결과도_알림도_없고_다시_시도하면_결과를_받는다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenAnswer(call -> {
			cancel(onlyJobId()).andExpect(jsonPath("$.status").value("FAILED"));
			return new AiCompletion(good(), 100);
		}).thenReturn(new AiCompletion(good(), 100));

		long jobId = id(requestBriefing("k1"));

		mockMvc.perform(get("/api/ai-jobs/" + jobId).with(user(login)))
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_JOB_CANCELLED"));
		assertThat(notices()).isZero();
		assertThat(results(jobId)).isZero();

		// 이미 하루 한도에 센 작업을 다시 돌리므로 작업 수는 그대로다
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(user(login)).with(this::realCsrf));
		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isEqualTo(1);
		assertThat(results(jobId)).isEqualTo(1);
		assertThat(onlyJobId()).isEqualTo(jobId);
	}

	@Test
	void 틀린_답이나_호출_실패가_중단한_뒤에_와도_다시_부르지_않고_실패_알림도_없다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenAnswer(call -> {
			cancel(onlyJobId());
			return new AiCompletion(bad(), 100);
		}).thenAnswer(call -> {
			cancel(onlyJobId());
			throw new AiClientException("AI_UNAVAILABLE", "x");
		});

		long jobId = id(requestBriefing("k1"));
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(user(login)).with(this::realCsrf));

		verify(aiChatClient, times(2)).complete(anyString(), anyString());
		assertThat(notices()).isZero();
		mockMvc.perform(get("/api/ai-jobs/" + jobId).with(user(login)))
				.andExpect(jsonPath("$.error.code").value("AI_JOB_CANCELLED"));
	}

	@Test
	void 중단하자마자_다시_시도하면_앞선_호출의_늦은_답과_실패를_버린다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenAnswer(call -> { // 앞선 호출이 끝나기 전에 새 실행이 성공한다
			cancel(onlyJobId());
			retry(onlyJobId());
			return new AiCompletion(good(), 100);
		}).thenReturn(new AiCompletion(good(), 200));

		long jobId = id(requestBriefing("k1"));

		verify(aiChatClient, times(2)).complete(anyString(), anyString());
		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isEqualTo(1);
		assertThat(results(jobId)).isEqualTo(1);
		mockMvc.perform(get("/api/ai-jobs/" + jobId).with(user(login))).andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void 새_실행이_도는_동안_앞선_호출이_끝나도_새_실행을_끝내지_않는다() throws Exception {
		CountDownLatch retried = new CountDownLatch(1);
		CountDownLatch oldDone = new CountDownLatch(1);
		AtomicReference<Throwable> oldError = new AtomicReference<>();
		when(aiChatClient.complete(anyString(), anyString())).thenAnswer(call -> {
			cancel(onlyJobId());
			retried.countDown();
			assertThat(oldDone.await(20, TimeUnit.SECONDS)).isTrue(); // 새 실행이 호출에 들어간 뒤에 실패로 돌아온다
			throw new AiClientException("AI_UNAVAILABLE", "x");
		}).thenAnswer(call -> {
			oldDone.countDown();
			firstRun.join(20_000); // 앞선 실행이 모두 끝날 때까지 새 호출을 붙잡아 둔다
			return new AiCompletion(good(), 200);
		});

		firstRun = new Thread(() -> {
			try {
				requestBriefing("k1");
			} catch (Throwable e) {
				oldError.set(e);
			}
		});
		firstRun.start();
		assertThat(retried.await(20, TimeUnit.SECONDS)).isTrue();
		long jobId = onlyJobId();
		retry(jobId);
		firstRun.join(20_000);

		assertThat(oldError.get()).isNull();
		assertThat(received(NotificationType.AI_JOB_FAILED)).isZero();
		assertThat(received(NotificationType.AI_JOB_SUCCEEDED)).isEqualTo(1);
		assertThat(results(jobId)).isEqualTo(1);
	}

	@Test
	void 이미_성공한_작업을_중단하면_결과는_두고_알림만_읽음으로_한다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(good(), 100));
		long jobId = id(requestBriefing("k1"));

		cancel(jobId).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("SUCCEEDED"));

		assertThat(results(jobId)).isEqualTo(1);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id = ? AND read_at IS NULL", Integer.class, owner)).isZero();
	}

	@Test
	void 남의_작업은_중단할_수_없다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(good(), 100));
		long jobId = id(requestBriefing("k1"));

		String stranger = login + "-x";
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', 'ai2', 'ai2')", stranger);
		try {
			mockMvc.perform(post("/api/ai-jobs/" + jobId + "/cancel").with(user(stranger)).with(this::realCsrf))
					.andExpect(status().isNotFound());
		} finally {
			jdbc.update("DELETE FROM users WHERE login_id = ?", stranger);
		}
	}

	// ---- 도우미 ----

	private Thread firstRun;

	ResultActions retry(long jobId) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(user(login)).with(this::realCsrf));
	}

	ResultActions cancel(long jobId) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs/" + jobId + "/cancel").with(user(login)).with(this::realCsrf));
	}

	long onlyJobId() {
		return jdbc.queryForObject("SELECT id FROM ai_job WHERE owner_id = ?", Long.class, owner);
	}

	int notices() {
		return jdbc.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id = ?", Integer.class, owner);
	}

	int results(long jobId) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ?", Integer.class, jobId);
	}

	int received(NotificationType type) {
		return jdbc.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id = ? AND type = ?", Integer.class, owner, type.name());
	}

	String good() {
		return """
				{"analysisId": 999, "status": "COMPLETE", "summary": "백엔드 경험 기록이 있습니다.",
				 "claims": [{"text": "회원 API 를 혼자 만든 기록이 있습니다.", "evidenceIds": ["EXP-%d", "CHK-%d"],
				             "evidenceType": "EXPERIENCE"}],
				 "uncertainties": ["선호 응답이 더 필요합니다."],
				 "nextQuestions": ["다시 해 보고 싶은가요?"]}""".formatted(e1, checkin);
	}

	String bad() {
		return """
				{"summary": "요약", "claims": [{"text": "없는 근거", "evidenceIds": ["EXP-987654"]}]}""";
	}

	ResultActions requestBriefing(String key) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs").with(user(login)).with(this::realCsrf).header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON).content("{\"feature\":\"BRIEFING\",\"snapshotId\":" + snapshotId + "}"));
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
