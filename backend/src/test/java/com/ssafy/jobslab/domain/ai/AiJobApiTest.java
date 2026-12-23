package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;
import com.ssafy.jobslab.global.client.ai.AiClientException;

import tools.jackson.databind.ObjectMapper;

/**
 * AI 작업 API (W1-12 브리핑). 테스트 설정은 작업을 요청 스레드에서 바로 실행하고(app.ai.async=false),
 * 모델 호출은 가짜(AiChatClient mock)라 실제 GMS 를 부르지 않는다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
@TestPropertySource(properties = "app.ai.unlimited-accounts= Free-Account , free@example.com ,")
class AiJobApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	ObjectMapper objectMapper;

	@MockitoBean
	AiChatClient aiChatClient;

	@Autowired
	com.ssafy.jobslab.domain.ai.service.AiJobRecovery recovery;

	/** 테스트 전체가 한 트랜잭션이라 MyBatis 1차 캐시가 남는다. JdbcTemplate 으로 바꾼 뒤 비운다. */
	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	long tester;
	long e1;
	long e2;
	long checkin;
	long snapshotId;

	@BeforeEach
	void setUp() throws Exception {
		tester = insertUser("tester", "홍길동");
		insertUser("other", "김철수");
		e1 = insertExperience(tester, "2026-11-02", "회원 API 만들기");
		e2 = insertExperience(tester, "2026-11-03", "주문 조회 쿼리 튜닝");
		tag(e1, 1, 2);
		tag(e2, 2, 2);
		checkin = insertCheckin(tester, e1, 4, "2026-11-02");
		insertCheckin(tester, e2, 3, "2026-11-03");
		snapshotId = id(mockMvc.perform(post("/api/analyses").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}")));
	}

	@Test
	void 브리핑은_202를_주고_근거_id가_맞으면_SUCCEEDED와_결과를_준다() throws Exception {
		answer(good());
		long jobId = id(requestBriefing("k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));

		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.feature").value("BRIEFING"))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.error").doesNotExist())
				.andExpect(jsonPath("$.result.analysisId").value(snapshotId))
				.andExpect(jsonPath("$.result.status").value("PARTIAL"))
				.andExpect(jsonPath("$.result.summary").value("백엔드 경험 기록이 있습니다."))
				.andExpect(jsonPath("$.result.claims[0].evidenceIds[0]").value("EXP-" + e1))
				.andExpect(jsonPath("$.result.claims[0].evidenceType").value("MIXED"))
				.andExpect(jsonPath("$.result.uncertainties[0]").value("선호 응답이 더 필요합니다."))
				.andExpect(jsonPath("$.result.nextQuestions[0]").value("다시 해 보고 싶은가요?"))
				.andExpect(jsonPath("$.result.promptVersion").value("briefing-v2"))
				.andExpect(jsonPath("$.finishedAt").isString());

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id = ? AND validation_error IS NULL",
				Long.class, jobId)).isEqualTo(1L);
		assertThat(jdbc.queryForObject("SELECT prompt_version FROM ai_job WHERE id = ?", String.class, jobId))
				.isEqualTo("briefing-v2");
	}

	@Test
	void finishedAt은_끝난_작업은_완료_시각_ISO이고_진행_중이면_null이다() throws Exception {
		answer(good());
		long done = id(requestBriefing("k1"));
		jdbc.update("UPDATE ai_job SET updated_at = '2026-12-08 09:05:07' WHERE id = ?", done);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + done)).andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.finishedAt").value("2026-12-08T09:05:07"));

		// 진행 중인 작업(PENDING, RUNNING)은 완료 시각이 없다
		for (String running : new String[] { "PENDING", "RUNNING" }) {
			jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key) VALUES (?, ?, 'BRIEFING', ?, ?)",
					tester, snapshotId, running, "run-" + running);
			long pending = jdbc.queryForObject("SELECT id FROM ai_job WHERE idempotency_key = ?", Long.class, "run-" + running);
			mockMvc.perform(get("/api/ai-jobs/" + pending)).andExpect(jsonPath("$.status").value(running))
					.andExpect(jsonPath("$.finishedAt").value((Object) null)).andExpect(jsonPath("$.result").doesNotExist());
		}
	}

	@Test
	void 실패한_작업도_finishedAt이_있다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenThrow(new AiClientException("AI_UNAVAILABLE", "x"));
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.finishedAt").isString());
	}

	@Test
	void 모델에는_근거_id와_점수를_보내고_이름은_보내지_않는다() throws Exception {
		answer(good());
		requestBriefing("k1");
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture());
		assertThat(userPrompt.getValue())
				.contains("EXP-" + e1, "CHK-" + checkin, "회원 API 만들기", "\"jobRole\":\"백엔드\"", "<data>")
				.doesNotContain("홍길동", "tester");
	}

	@Test
	void 없는_근거_id는_한_번_다시_부르고_또_틀리면_FAILED_AI_INVALID_OUTPUT() throws Exception {
		answer(bad());
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.result").doesNotExist())
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT"));
		verify(aiChatClient, times(2)).complete(anyString(), anyString());
		assertThat(jdbc.queryForList("SELECT validation_error FROM ai_call_log WHERE ai_job_id = ? ORDER BY id",
				String.class, jobId)).containsExactly("AI_INVALID_OUTPUT:UNKNOWN_EVIDENCE_ID",
						"AI_INVALID_OUTPUT:UNKNOWN_EVIDENCE_ID");
	}

	@Test
	void 근거_없는_주장은_빼고_나머지로_SUCCEEDED() throws Exception {
		answer("""
				{"summary": "요약",
				 "claims": [{"text": "QA 직무는 기록이 없어 판단할 수 없습니다.", "evidenceIds": []},
				            {"text": "회원 API 를 만든 기록이 있습니다.", "evidenceIds": ["EXP-%d"]},
				            {"text": "근거 칸이 없는 주장"}],
				 "nextQuestions": ["질문"]}""".formatted(e1));
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.claims.length()").value(1))
				.andExpect(jsonPath("$.result.claims[0].evidenceIds[0]").value("EXP-" + e1));
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	@Test
	void 주장이_모두_근거가_없으면_FAILED_CLAIM_WITHOUT_EVIDENCE() throws Exception {
		answer("""
				{"summary": "요약", "claims": [{"text": "QA 직무는 기록이 없습니다.", "evidenceIds": []}]}""");
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(jsonPath("$.status").value("FAILED"));
		assertThat(jdbc.queryForList("SELECT validation_error FROM ai_call_log WHERE ai_job_id = ? ORDER BY id",
				String.class, jobId)).containsExactly("AI_INVALID_OUTPUT:CLAIM_WITHOUT_EVIDENCE",
						"AI_INVALID_OUTPUT:CLAIM_WITHOUT_EVIDENCE");
	}

	@Test
	void 첫_응답이_틀리고_두번째가_맞으면_SUCCEEDED() throws Exception {
		when(aiChatClient.complete(anyString(), anyString()))
				.thenReturn(new AiCompletion(bad(), 100), new AiCompletion(good(), 120));
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		ArgumentCaptor<String> prompts = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient, times(2)).complete(anyString(), prompts.capture());
		assertThat(prompts.getAllValues().get(1)).contains("UNKNOWN_EVIDENCE_ID");
	}

	@Test
	void 같은_입력은_저장된_결과를_쓰고_모델을_다시_부르지_않는다() throws Exception {
		answer(good());
		long first = id(requestBriefing("k1"));
		// 요청 응답에 결과가 같이 와야 화면이 조회 없이 끝난 상태를 보여 줄 수 있다.
		long second = id(requestBriefing("k2").andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.summary").value("백엔드 경험 기록이 있습니다.")));
		assertThat(second).isNotEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id = ?", Integer.class, second)).isZero();
		mockMvc.perform(get("/api/ai-jobs/" + second)).andExpect(jsonPath("$.result.summary").exists());
	}

	@Test
	void 같은_Idempotency_Key는_같은_작업을_주고_다른_분석이면_409() throws Exception {
		answer(good());
		long first = id(requestBriefing("same"));
		long again = id(requestBriefing("same").andExpect(jsonPath("$.result.summary").exists()));
		assertThat(again).isEqualTo(first);
		long otherSnapshot = id(mockMvc.perform(post("/api/analyses").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-13\"}")));
		postJob("{\"feature\":\"BRIEFING\",\"snapshotId\":" + otherSnapshot + "}", "same")
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 실행_중인_작업에_같은_키로_다시_요청하면_같은_작업을_주고_새_작업도_모델_호출도_없다() throws Exception {
		answer(good());
		long first = id(requestBriefing("running"));
		// 화면의 [결과 다시 보기]처럼 작업이 RUNNING 인 동안 같은 키로 다시 요청한다.
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", first);
		sqlSession.clearCache();
		int rows = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class);

		long again = id(requestBriefing("running").andExpect(jsonPath("$.status").value("RUNNING"))
				.andExpect(jsonPath("$.finishedAt").doesNotExist()));

		assertThat(again).isEqualTo(first);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isEqualTo(rows); // 새 작업도 하루 한도 소모도 없다
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	@Test
	void 호출_실패는_FAILED_AI_UNAVAILABLE이고_retry로_다시_실행한다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString()))
				.thenThrow(new AiClientException("AI_UNAVAILABLE", "x"))
				.thenReturn(new AiCompletion(good(), 100));
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_UNAVAILABLE"))
				.andExpect(jsonPath("$.error.message").exists());

		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf))
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.id").value(jobId))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"));
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_RETRYABLE"));
	}

	@Test
	void 다른_사람의_작업과_분석은_404() throws Exception {
		answer(good());
		long jobId = id(requestBriefing("k1"));
		long other = jdbc.queryForObject("SELECT id FROM users WHERE login_id = 'other'", Long.class);
		jdbc.update("UPDATE ai_job SET owner_id = ? WHERE id = ?", other, jobId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_FOUND"));

		jdbc.update("UPDATE analysis_snapshot SET user_id = ? WHERE id = ?", other, snapshotId);
		sqlSession.clearCache();
		requestBriefing("k2").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
	}

	@Test
	void 근거가_지워지면_저장된_브리핑을_숨기고_ANALYSIS_INVALIDATED() throws Exception {
		answer(good());
		long jobId = id(requestBriefing("k1"));
		jdbc.update("DELETE FROM checkin WHERE id = ?", checkin);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.result").doesNotExist())
				.andExpect(jsonPath("$.error.code").value("ANALYSIS_INVALIDATED"));
		// 같은 키로 다시 받아도 숨긴다.
		requestBriefing("k1").andExpect(jsonPath("$.result").doesNotExist())
				.andExpect(jsonPath("$.error.code").value("ANALYSIS_INVALIDATED"));
	}

	@Test
	void 지원하지_않는_기능과_분석_없는_요청은_400() throws Exception {
		postJob("{\"feature\":\"EXTRACT\",\"snapshotId\":" + snapshotId + "}", "k1") // 추출은 운영자 경로로만
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("UNSUPPORTED_FEATURE"));
		postJob("{\"feature\":\"BRIEFING\"}", "k2")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("SNAPSHOT_REQUIRED"));
		postJob("{}", "k3")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void 하루_한도를_넘으면_429() throws Exception {
		for (int i = 0; i < 20; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
					+ " VALUES (?, ?, 'BRIEFING', 'FAILED', ?)", tester, snapshotId, "seed-" + i);
		}
		sqlSession.clearCache();
		requestBriefing("k1")
				.andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"))
				.andExpect(jsonPath("$.message").value("오늘 AI 요청 한도(20회)를 다 썼어요. 내일 다시 요청할 수 있어요."));
	}

	// ---- 받은 브리핑 다시 보기 (GET /api/analyses/{id}/briefing, WT-07) ----

	@Test
	void 브리핑을_요청한_적이_없으면_204() throws Exception {
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isNoContent())
				.andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.content().string(""));
	}

	@Test
	void 받은_브리핑은_200으로_결과까지_다시_준다() throws Exception {
		answer(good());
		long jobId = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.id").value(jobId))
				.andExpect(jsonPath("$.feature").value("BRIEFING"))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.summary").value("백엔드 경험 기록이 있습니다."))
				.andExpect(jsonPath("$.finishedAt").isString());
	}

	@Test
	void 진행_중이거나_실패한_브리핑도_상태_그대로_준다() throws Exception {
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key) VALUES (?, ?, 'BRIEFING', 'RUNNING', 'run-1')",
				tester, snapshotId);
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.status").value("RUNNING"))
				.andExpect(jsonPath("$.result").doesNotExist()).andExpect(jsonPath("$.finishedAt").value((Object) null));

		jdbc.update("UPDATE ai_job SET status = 'FAILED' WHERE idempotency_key = 'run-1'");
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_JOB_FAILED"));
	}

	@Test
	void 남의_분석이나_없는_분석은_404() throws Exception {
		answer(good());
		requestBriefing("k1");
		mockMvc.perform(get("/api/analyses/987654/briefing"))
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));

		long other = jdbc.queryForObject("SELECT id FROM users WHERE login_id = 'other'", Long.class);
		jdbc.update("UPDATE analysis_snapshot SET user_id = ? WHERE id = ?", other, snapshotId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
	}

	@Test
	void 근거가_지워진_분석의_브리핑은_FAILED_ANALYSIS_INVALIDATED로_숨긴다() throws Exception {
		answer(good());
		requestBriefing("k1");
		jdbc.update("DELETE FROM checkin WHERE id = ?", checkin);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.result").doesNotExist())
				.andExpect(jsonPath("$.error.code").value("ANALYSIS_INVALIDATED"));
	}

	@Test
	void 브리핑이_여러_개면_가장_최근_것을_준다() throws Exception {
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key) VALUES (?, ?, 'BRIEFING', 'FAILED', 'old')",
				tester, snapshotId);
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key) VALUES (?, ?, 'BRIEFING', 'PENDING', 'new')",
				tester, snapshotId);
		// 다른 기능·다른 분석의 작업은 섞이지 않는다
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key) VALUES (?, ?, 'EXPERIMENT', 'FAILED', 'exp')",
				tester, snapshotId);
		long newest = jdbc.queryForObject("SELECT id FROM ai_job WHERE idempotency_key = 'new'", Long.class);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing"))
				.andExpect(status().isOk()).andExpect(jsonPath("$.id").value(newest))
				.andExpect(jsonPath("$.status").value("PENDING"));
	}

	@Test
	void 조회해도_하루_한도_사용량과_모델_호출이_늘지_않는다() throws Exception {
		answer(good());
		requestBriefing("k1");
		long jobs = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Long.class);
		long calls = jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log", Long.class);
		for (int i = 0; i < 3; i++) {
			mockMvc.perform(get("/api/analyses/" + snapshotId + "/briefing")).andExpect(status().isOk());
		}
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Long.class)).isEqualTo(jobs);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log", Long.class)).isEqualTo(calls);
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	// ---- 서버 오류로 실패한 작업은 하루 한도에서 뺀다 (QA D-3) ----

	@Test
	void AI_UNAVAILABLE로_실패한_작업은_하루_한도에_세지_않는다() throws Exception {
		seedSucceeded(19);
		when(aiChatClient.complete(anyString(), anyString()))
				.thenThrow(new AiClientException("AI_UNAVAILABLE", "x")) // 20번째 요청: 서버 오류로 실패
				.thenReturn(new AiCompletion(good(), 100));
		long failed = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + failed)).andExpect(jsonPath("$.error.code").value("AI_UNAVAILABLE"));
		sqlSession.clearCache();

		requestBriefing("k2").andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void AI_INVALID_OUTPUT으로_실패한_작업은_토큰을_썼으므로_계속_센다() throws Exception {
		seedSucceeded(19);
		answer(bad()); // 두 번 다 근거가 틀려 AI_INVALID_OUTPUT
		long failed = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + failed)).andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT"));
		sqlSession.clearCache();

		requestBriefing("k2").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	@Test
	void 서버_재시작으로_멈춘_작업_AI_JOB_INTERRUPTED는_하루_한도에서_빠진다() throws Exception {
		seedSucceeded(19);
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
				+ " VALUES (?, ?, 'BRIEFING', 'RUNNING', 'stuck')", tester, snapshotId);
		sqlSession.clearCache();
		requestBriefing("k1").andExpect(status().isTooManyRequests()); // 진행 중인 작업은 센다

		recovery.recover(jdbc.queryForObject("SELECT MAX(id) FROM ai_job", Long.class));
		sqlSession.clearCache();
		assertThat(jdbc.queryForObject("SELECT validation_error FROM ai_call_log WHERE ai_job_id ="
				+ " (SELECT id FROM ai_job WHERE idempotency_key = 'stuck')", String.class)).isEqualTo("AI_JOB_INTERRUPTED");

		answer(good());
		requestBriefing("k2").andExpect(status().isAccepted());
	}

	@Test
	void 진행_중인_작업은_하루_한도에_센다() throws Exception {
		for (String running : new String[] { "PENDING", "RUNNING" }) {
			jdbc.update("DELETE FROM ai_job WHERE owner_id = ? AND idempotency_key LIKE 'seed-%'", tester);
			seedSucceeded(19);
			jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
					+ " VALUES (?, ?, 'BRIEFING', ?, ?)", tester, snapshotId, running, "run-" + running);
			sqlSession.clearCache();
			requestBriefing("k-" + running).andExpect(status().isTooManyRequests())
					.andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
		}
	}

	@Test
	void 서버_오류로_실패한_작업을_retry로_성공시키면_그_작업은_다시_센다() throws Exception {
		seedSucceeded(19);
		when(aiChatClient.complete(anyString(), anyString()))
				.thenThrow(new AiClientException("AI_UNAVAILABLE", "x"))
				.thenReturn(new AiCompletion(good(), 100));
		long jobId = id(requestBriefing("k1"));
		sqlSession.clearCache();

		// 같은 작업 행을 FAILED -> PENDING -> SUCCEEDED 로 다시 돌린다(새 행이 없다). 성공하면 20번째로 센다.
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf))
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.id").value(jobId))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"));
		sqlSession.clearCache();

		requestBriefing("k2").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	// 한도에서 빠진 실패 작업을 다시 시도하면 다시 센다. 그사이 자리가 찼으면 다시 시도도 막는다 (Codex PR #567).
	@Test
	void 서버_오류로_빠진_자리를_새_작업이_채웠으면_그_실패_작업은_다시_시도할_수_없다() throws Exception {
		seedSucceeded(19);
		when(aiChatClient.complete(anyString(), anyString()))
				.thenThrow(new AiClientException("AI_UNAVAILABLE", "x"))
				.thenReturn(new AiCompletion(good(), 100));
		long failed = id(requestBriefing("k1"));
		sqlSession.clearCache();
		requestBriefing("k2").andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED")); // 20번째
		sqlSession.clearCache();

		mockMvc.perform(post("/api/ai-jobs/" + failed + "/retry").with(this::realCsrf))
				.andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
		sqlSession.clearCache();
		assertThat(jdbc.queryForObject("SELECT status FROM ai_job WHERE id = ?", String.class, failed)).isEqualTo("FAILED");
	}

	@Test
	void 이미_한도에_센_실패_작업은_한도에_닿아도_다시_시도할_수_있다() throws Exception {
		seedSucceeded(19);
		answer(bad());
		long failed = id(requestBriefing("k1")); // AI_INVALID_OUTPUT 은 20번째로 센다
		sqlSession.clearCache();
		requestBriefing("k2").andExpect(status().isTooManyRequests());

		answer(good());
		mockMvc.perform(post("/api/ai-jobs/" + failed + "/retry").with(this::realCsrf))
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void 어제_서버_오류로_실패한_작업은_오늘_한도와_상관없이_다시_시도할_수_있다() throws Exception {
		seedSucceeded(20);
		// 어제 만든 작업은 오늘 한도에 세지 않으므로 다시 시도해도 오늘 자리를 쓰지 않는다(기존 동작).
		java.time.LocalDateTime yesterday = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).atStartOfDay().minusHours(12);
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key, created_at)"
				+ " VALUES (?, ?, 'BRIEFING', 'FAILED', 'yesterday', ?)", tester, snapshotId, java.sql.Timestamp.valueOf(yesterday));
		long failed = jdbc.queryForObject("SELECT id FROM ai_job WHERE idempotency_key = 'yesterday'", Long.class);
		jdbc.update("INSERT INTO ai_call_log (ai_job_id, token_usage, latency_ms, validation_error) VALUES (?, 0, 0, 'AI_UNAVAILABLE')", failed);
		sqlSession.clearCache();

		answer(good());
		mockMvc.perform(post("/api/ai-jobs/" + failed + "/retry").with(this::realCsrf))
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	// 한 번이라도 모델 응답을 받은 작업은 토큰을 썼으므로, 마지막이 연결 오류여도 계속 센다 (Codex PR #567).
	@Test
	void 첫_응답이_검증에_실패하고_두_번째_호출이_연결_오류면_계속_센다() throws Exception {
		seedSucceeded(19);
		when(aiChatClient.complete(anyString(), anyString()))
				.thenReturn(new AiCompletion(bad(), 100))
				.thenThrow(new AiClientException("AI_UNAVAILABLE", "x"));
		long failed = id(requestBriefing("k1"));
		mockMvc.perform(get("/api/ai-jobs/" + failed)).andExpect(jsonPath("$.error.code").value("AI_UNAVAILABLE"));
		sqlSession.clearCache();

		requestBriefing("k2").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	@Test
	void 센_실패를_장애_중에_다시_시도해_연결_오류로_끝나도_계속_센다() throws Exception {
		seedSucceeded(19);
		answer(bad());
		long failed = id(requestBriefing("k1")); // AI_INVALID_OUTPUT: 20번째로 센다
		sqlSession.clearCache();

		when(aiChatClient.complete(anyString(), anyString())).thenThrow(new AiClientException("AI_UNAVAILABLE", "x"));
		mockMvc.perform(post("/api/ai-jobs/" + failed + "/retry").with(this::realCsrf))
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("FAILED"));
		sqlSession.clearCache();

		requestBriefing("k2").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	@Test
	void 운영자는_한도를_넘겨도_새_요청과_재시도가_된다() throws Exception {
		jdbc.update("UPDATE users SET role = 'ADMIN' WHERE id = ?", tester);
		seedSucceeded(19);
		when(aiChatClient.complete(anyString(), anyString())).thenThrow(new AiClientException("AI_UNAVAILABLE", "x"));
		long freed = id(requestBriefing("k1")); // 서버 오류라 쓴 횟수에서 빠진다
		seedSucceeded("more-", 5);

		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.used").value(24))
				.andExpect(jsonPath("$.remaining").value(0)).andExpect(jsonPath("$.unlimited").value(true));
		requestBriefing("k2").andExpect(status().isAccepted());
		mockMvc.perform(post("/api/ai-jobs/" + freed + "/retry").with(this::realCsrf)).andExpect(status().isAccepted());

		// 역할을 잃으면 바로 일반 회원 한도를 받는다
		jdbc.update("UPDATE users SET role = 'USER' WHERE id = ?", tester);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.unlimited").value(false));
		requestBriefing("k3").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	// ---- 하루 한도 예외 계정 (AI_UNLIMITED_ACCOUNTS) ----

	@Test
	void 예외_목록의_로그인_아이디는_한도를_받지_않고_운영자_권한은_생기지_않는다() throws Exception {
		renameTester("free-account");
		seedSucceeded(20);
		answer(good());

		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.unlimited").value(true));
		requestBriefing("k1").andExpect(status().isAccepted());
		mockMvc.perform(get("/api/admin/dashboard")).andExpect(status().isForbidden());
		assertThat(jdbc.queryForObject("SELECT role FROM users WHERE id = ?", String.class, tester)).isEqualTo("USER");
	}

	@Test
	void 이메일_아이디는_인증한_경우만_예외로_본다() throws Exception {
		renameTester("Free@Example.com");
		seedSucceeded(20);
		answer(good());
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.unlimited").value(false));
		requestBriefing("k1").andExpect(status().isTooManyRequests());

		jdbc.update("UPDATE users SET email_verified_at = CURRENT_TIMESTAMP WHERE id = ?", tester);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.unlimited").value(true));
		requestBriefing("k2").andExpect(status().isAccepted());
	}

	@Test
	void 구글_가입_회원은_확인된_구글_이메일로_예외를_본다() throws Exception {
		jdbc.update("INSERT INTO oauth_account (user_id, provider, provider_user_id, provider_login)"
				+ " VALUES (?, 'GOOGLE', 'sub-free', 'Free@Example.com')", tester);
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.unlimited").value(true));

		jdbc.update("UPDATE oauth_account SET provider_login = 'someone@example.com' WHERE user_id = ?", tester);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.unlimited").value(false));
	}

	/** 준비가 끝난 tester 의 아이디를 바꾸고 그 아이디로 로그인한 것으로 둔다. */
	void renameTester(String loginId) {
		jdbc.update("UPDATE users SET login_id = ? WHERE id = ?", loginId, tester);
		sqlSession.clearCache();
		org.springframework.security.test.context.TestSecurityContextHolder.setAuthentication(
				new org.springframework.security.authentication.TestingAuthenticationToken(loginId, "n/a", "ROLE_USER"));
	}

	void seedSucceeded(int count) {
		seedSucceeded("seed-", count);
	}

	void seedSucceeded(String keyPrefix, int count) {
		for (int i = 0; i < count; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
					+ " VALUES (?, ?, 'BRIEFING', 'SUCCEEDED', ?)", tester, snapshotId, keyPrefix + i);
		}
		sqlSession.clearCache();
	}

	// ---- 오늘 남은 AI 횟수 (QA D-21) ----

	@Test
	void 사용한_작업이_없으면_used_0_remaining_20() throws Exception {
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(status().isOk())
				.andExpect(jsonPath("$.limit").value(20)).andExpect(jsonPath("$.used").value(0))
				.andExpect(jsonPath("$.remaining").value(20))
				.andExpect(jsonPath("$.resetsAt").value(
						java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).plusDays(1) + "T00:00:00+09:00"));
	}

	@Test
	void 성공_3_서버_오류_실패_2_근거_실패_1이면_used_4() throws Exception {
		seedSucceeded(3);
		seedFailed("server-1", "AI_UNAVAILABLE");
		seedFailed("server-2", "AI_BUSY");
		seedFailed("bad-1", "AI_INVALID_OUTPUT");
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.used").value(4))
				.andExpect(jsonPath("$.remaining").value(16));
	}

	@Test
	void 한도를_넘게_쌓여도_remaining은_0이다() throws Exception {
		seedSucceeded(23);
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.used").value(23))
				.andExpect(jsonPath("$.remaining").value(0));
	}

	@Test
	void 남의_작업과_EXTRACT는_세지_않는다() throws Exception {
		long other = jdbc.queryForObject("SELECT id FROM users WHERE login_id = 'other'", Long.class);
		for (int i = 0; i < 5; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
					+ " VALUES (?, ?, 'BRIEFING', 'SUCCEEDED', ?)", other, snapshotId, "other-" + i);
		}
		for (int i = 0; i < 3; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key)"
					+ " VALUES (?, 'EXTRACT', 'SUCCEEDED', ?)", tester, "extract-" + i);
		}
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.used").value(0))
				.andExpect(jsonPath("$.remaining").value(20));
	}

	@Test
	void quota의_remaining과_실제_429가_일치한다() throws Exception {
		seedSucceeded(19);
		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.remaining").value(1));
		answer(good());
		requestBriefing("k1").andExpect(status().isAccepted()); // remaining 1 이면 통과
		sqlSession.clearCache();

		mockMvc.perform(get("/api/ai-jobs/quota")).andExpect(jsonPath("$.remaining").value(0));
		requestBriefing("k2").andExpect(status().isTooManyRequests()); // remaining 0 이면 429
	}

	void seedFailed(String key, String errorCode) {
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
				+ " VALUES (?, ?, 'BRIEFING', 'FAILED', ?)", tester, snapshotId, key);
		long jobId = jdbc.queryForObject("SELECT id FROM ai_job WHERE idempotency_key = ?", Long.class, key);
		jdbc.update("INSERT INTO ai_call_log(ai_job_id, validation_error) VALUES (?, ?)", jobId, errorCode);
		sqlSession.clearCache();
	}

	// ---- 도우미 ----

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(content, 150));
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
		return postJob("{\"feature\":\"BRIEFING\",\"snapshotId\":" + snapshotId + "}", key);
	}

	ResultActions postJob(String body, String key) throws Exception {
		return mockMvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
				.post("/api/ai-jobs").with(this::realCsrf).header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	/** AnalysisApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다. */
	MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
		try {
			jakarta.servlet.http.Cookie token = mockMvc.perform(get("/api/health")).andReturn().getResponse()
					.getCookie("XSRF-TOKEN");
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

	long insertUser(String loginId, String name) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId,
				name, name);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertExperience(long userId, String doneDate, String task) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, ?, 'PROJECT', ?)", userId,
				doneDate, task);
		return jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
	}

	void tag(long experienceId, long competencyId, int level) {
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, ?, ?)",
				experienceId, competencyId, level);
	}

	long insertCheckin(long userId, long experienceId, int retryIntent, String doneDate) {
		jdbc.update("INSERT INTO checkin (user_id, experience_id, job_role_id, reason, retry_intent, immersion, done_date)"
				+ " VALUES (?, ?, 1, '재미있었다', ?, 4, ?)", userId, experienceId, retryIntent, doneDate);
		return jdbc.queryForObject("SELECT MAX(id) FROM checkin", Long.class);
	}

}
