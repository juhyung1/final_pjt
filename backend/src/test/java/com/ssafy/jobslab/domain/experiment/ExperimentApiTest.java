package com.ssafy.jobslab.domain.experiment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * W1-13 AI 실험 제안(EXPERIMENT 작업)과 W2-02 상태 전이·회고까지 실험 API (명세 2.7). 모델 호출은 가짜(AiChatClient mock)다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class ExperimentApiTest {

	static final long ROLE = 1;

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	ObjectMapper objectMapper;

	@MockitoBean
	AiChatClient aiChatClient;

	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	@Autowired
	com.ssafy.jobslab.domain.ai.service.RetroPrompt retroPrompt;

	long tester;
	long e1;
	long checkin;
	long snapshotId;

	@BeforeEach
	void setUp() throws Exception {
		tester = insertUser("tester", "홍길동");
		insertUser("other", "김철수");
		e1 = insertExperience(tester, "2026-11-02", "회원 API 만들기");
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 2)", e1);
		jdbc.update("INSERT INTO checkin (user_id, experience_id, job_role_id, reason, retry_intent, immersion,"
				+ " done_date) VALUES (?, ?, 1, '재미있었다', 4, 4, '2026-11-02')", tester, e1);
		checkin = jdbc.queryForObject("SELECT MAX(id) FROM checkin", Long.class);
		snapshotId = id(mockMvc.perform(post("/api/analyses").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}")));
	}

	// ---- AI 제안 (POST /api/ai-jobs feature=EXPERIMENT) ----

	@Test
	void 제안은_SUCCEEDED되고_제안_행이_저장되며_목록에서_근거와_함께_보인다() throws Exception {
		answer(good());
		long jobId = id(requestExperiment("k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.jobRoleId").value(ROLE))
				.andExpect(jsonPath("$.result.proposals.length()").value(2))
				.andExpect(jsonPath("$.result.promptVersion").value("experiment-v1")));

		ArgumentCaptor<String> user = ArgumentCaptor.forClass(String.class);
		org.mockito.Mockito.verify(aiChatClient).complete(anyString(), user.capture());
		assertThat(user.getValue()).contains("EXP-" + e1).contains("\"availableMinutes\":120");

		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(jobId)))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.availableMinutes").value(120))
				.andExpect(jsonPath("$.content.length()").value(2))
				.andExpect(jsonPath("$.content[0].aiJobId").value(jobId))
				.andExpect(jsonPath("$.content[0].jobRoleId").value(ROLE))
				.andExpect(jsonPath("$.content[0].jobRoleName").isNotEmpty())
				.andExpect(jsonPath("$.content[0].task").value("회원 API 에 페이지네이션 붙이기"))
				.andExpect(jsonPath("$.content[0].reason").value("API 경험을 한 번 더 확인합니다."))
				.andExpect(jsonPath("$.content[0].budgetMinutes").value(60))
				.andExpect(jsonPath("$.content[0].evidence[0].id").value("EXP-" + e1))
				.andExpect(jsonPath("$.content[0].evidence[0].sourceType").value("EXPERIENCE"))
				.andExpect(jsonPath("$.content[0].evidence[0].experienceId").value(e1))
				.andExpect(jsonPath("$.content[0].experimentId").doesNotExist())
				.andExpect(jsonPath("$.content[1].task").value("쿼리 실행 계획 읽어 보기"))
				// 체크아웃 근거는 sourceId 가 체크아웃 id 이고, 링크용 experienceId 가 같이 온다
				.andExpect(jsonPath("$.content[1].evidence[0].sourceType").value("CHECKIN"))
				.andExpect(jsonPath("$.content[1].evidence[0].sourceId").value(checkin))
				.andExpect(jsonPath("$.content[1].evidence[0].experienceId").value(e1));
	}

	@Test
	void 가용_시간을_넘거나_모르는_근거면_한번_더_묻고_또_틀리면_FAILED() throws Exception {
		when(aiChatClient.complete(anyString(), anyString()))
				.thenReturn(new AiCompletion(overTime(), 100), new AiCompletion(unknownEvidence(), 100));
		long jobId = id(requestExperiment("k1").andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT")));
		org.mockito.Mockito.verify(aiChatClient, org.mockito.Mockito.times(2)).complete(anyString(), anyString());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experiment_proposal WHERE ai_job_id = ?", Long.class,
				jobId)).isZero();
		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(jobId)))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_SUCCEEDED"));
	}

	@Test
	void 주간_가용_시간은_프로필에서_가져온다() throws Exception {
		jdbc.update("INSERT INTO user_profile (user_id, weekly_minutes) VALUES (?, 90)", tester);
		answer(good());
		requestExperiment("k1").andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.availableMinutes").value(90));
	}

	@Test
	void 분석을_고르지_않으면_최신_분석을_쓴다() throws Exception {
		answer(good());
		postJob("{\"feature\":\"EXPERIMENT\",\"jobRoleId\":1}", "k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.analysisId").value(snapshotId));
		postJob("{\"feature\":\"EXPERIMENT\",\"jobRoleId\":1}", "k1").andExpect(status().isAccepted());
	}

	@Test
	void 직무가_없거나_분석에_없는_직무면_거절() throws Exception {
		postJob("{\"feature\":\"EXPERIMENT\",\"snapshotId\":" + snapshotId + "}", "k1")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("JOB_ROLE_REQUIRED"));
		postJob("{\"feature\":\"EXPERIMENT\",\"snapshotId\":" + snapshotId + ",\"jobRoleId\":987654}", "k3")
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
	}

	@Test
	void 브리핑_작업의_제안을_보면_400_남의_작업이면_404() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion("""
				{"summary": "요약", "claims": [], "uncertainties": [], "nextQuestions": []}""", 10));
		long briefing = id(postJob("{\"feature\":\"BRIEFING\",\"snapshotId\":" + snapshotId + "}", "b1"));
		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(briefing)))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("NOT_EXPERIMENT_JOB"));
		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", "987654"))
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("AI_JOB_NOT_FOUND"));
	}

	@Test
	void 근거가_지워진_분석의_제안은_409_ANALYSIS_INVALIDATED() throws Exception {
		answer(good());
		long jobId = id(requestExperiment("k1"));
		long proposal = firstProposal(jobId);
		jdbc.update("DELETE FROM checkin WHERE id = ?", checkin);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(jobId)))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ANALYSIS_INVALIDATED"));
		accept(proposal, "{}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("ANALYSIS_INVALIDATED"));
	}

	// ---- 수락 ----

	@Test
	void 수락하면_고친_값으로_PLANNED_실험이_생기고_다시_수락하면_같은_실험() throws Exception {
		answer(good());
		long jobId = id(requestExperiment("k1"));
		long proposal = firstProposal(jobId);

		long experimentId = id(accept(proposal, "{\"budgetMinutes\":45,\"criterion\":\"  \"}")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.status").value("PLANNED"))
				.andExpect(jsonPath("$.proposalId").value(proposal))
				.andExpect(jsonPath("$.jobRoleId").value(ROLE))
				.andExpect(jsonPath("$.task").value("회원 API 에 페이지네이션 붙이기"))
				.andExpect(jsonPath("$.budgetMinutes").value(45))
				.andExpect(jsonPath("$.expectedOutput").value("PR 링크"))
				.andExpect(jsonPath("$.criterion").doesNotExist())
				.andExpect(jsonPath("$.retrospective").doesNotExist()));

		accept(proposal, "{\"budgetMinutes\":30}").andExpect(status().isCreated())
				.andExpect(jsonPath("$.id").value(experimentId))
				.andExpect(jsonPath("$.budgetMinutes").value(45));
		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(jobId)))
				.andExpect(jsonPath("$.content[0].experimentId").value(experimentId));
	}

	@Test
	void 남의_제안은_404_잘못된_값은_400() throws Exception {
		answer(good());
		long proposal = firstProposal(id(requestExperiment("k1")));
		accept(proposal, "{\"budgetMinutes\":3}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		accept(proposal, "{\"task\":\"   \"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		jdbc.update("UPDATE experiment_proposal SET user_id = (SELECT id FROM users WHERE login_id = 'other')");
		sqlSession.clearCache();
		accept(proposal, "{}").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("PROPOSAL_NOT_FOUND"));
	}

	// ---- 직접 작성·목록·수정·삭제 ----

	@Test
	void 직접_작성하고_목록은_최신순_상태로_거른다() throws Exception {
		long first = id(create("{\"jobRoleId\":1,\"task\":\"  첫 실험 \",\"budgetMinutes\":30}")
				.andExpect(status().isCreated())
				.andExpect(jsonPath("$.task").value("첫 실험"))
				.andExpect(jsonPath("$.proposalId").doesNotExist()));
		long second = id(create("{\"jobRoleId\":1,\"task\":\"둘째 실험\",\"budgetMinutes\":60,"
				+ "\"expectedOutput\":\"노트\"}"));
		jdbc.update("UPDATE experiment SET status = 'COMPLETED' WHERE id = ?", first);
		sqlSession.clearCache();

		mockMvc.perform(get("/api/experiments"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(2))
				.andExpect(jsonPath("$.content[0].id").value(second))
				.andExpect(jsonPath("$.content[1].id").value(first));
		mockMvc.perform(get("/api/experiments").param("status", "COMPLETED"))
				.andExpect(jsonPath("$.totalElements").value(1))
				.andExpect(jsonPath("$.content[0].id").value(first));
		mockMvc.perform(get("/api/experiments").param("status", "DONE"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_STATUS"));
		mockMvc.perform(get("/api/experiments").param("size", "51"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PAGE"));
	}

	@Test
	void 직접_작성_검증() throws Exception {
		create("{\"jobRoleId\":987654,\"task\":\"실험\",\"budgetMinutes\":30}")
				.andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
		create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":601}")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		create("{\"jobRoleId\":1,\"task\":\"" + "가".repeat(501) + "\",\"budgetMinutes\":30}")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void PLANNED만_고칠_수_있고_남의_실험은_404() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30,\"criterion\":\"끝까지\"}"));
		update(id, "{\"budgetMinutes\":40,\"criterion\":\"\"}").andExpect(status().isOk())
				.andExpect(jsonPath("$.task").value("실험"))
				.andExpect(jsonPath("$.budgetMinutes").value(40))
				.andExpect(jsonPath("$.criterion").doesNotExist());

		jdbc.update("UPDATE experiment SET status = 'IN_PROGRESS' WHERE id = ?", id);
		sqlSession.clearCache();
		update(id, "{\"budgetMinutes\":50}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_EDITABLE"));

		jdbc.update("UPDATE experiment SET owner_id = (SELECT id FROM users WHERE login_id = 'other') WHERE id = ?",
				id);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/experiments/" + id)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_FOUND"));
	}

	@Test
	void 삭제는_회고까지_지우고_게시글에_연결되면_409() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		jdbc.update("INSERT INTO retrospective (experiment_id, actual) VALUES (?, '해 봤다')", id);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/experiments/" + id))
				.andExpect(jsonPath("$.retrospective.actual").value("해 봤다"));

		jdbc.update("INSERT INTO post (author_id, board_type, experiment_id, title, body, visibility)"
				+ " VALUES (?, 'FREE', ?, '글', '본문', 'PUBLIC')", tester, id);
		mockMvc.perform(delete("/api/experiments/" + id).with(this::realCsrf)).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_REFERENCED"));

		jdbc.update("DELETE FROM post WHERE experiment_id = ?", id);
		sqlSession.clearCache();
		mockMvc.perform(delete("/api/experiments/" + id).with(this::realCsrf)).andExpect(status().isNoContent());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM retrospective WHERE experiment_id = ?", Long.class, id))
				.isZero();
		sqlSession.clearCache();
		mockMvc.perform(get("/api/experiments/" + id)).andExpect(status().isNotFound());
	}

	// ---- 상태 전이·회고 (W2-02, JL09) ----

	@Test
	void 시작하면_새_분석이_before가_되고_회고를_저장하면_완료되며_재분석이_after가_된다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		long before = jsonLong(changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("IN_PROGRESS"))
				.andExpect(jsonPath("$.afterSnapshotId").doesNotExist()), "beforeSnapshotId");
		assertThat(before).isNotEqualTo(snapshotId);
		assertThat(jdbc.queryForObject("SELECT period_start FROM analysis_snapshot WHERE id = ?", String.class,
				before)).isEqualTo("2026-11-01"); // 최신 분석의 시작일부터
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk()) // 두 번 눌러도 그대로
				.andExpect(jsonPath("$.beforeSnapshotId").value(before));
		update(id, "{\"budgetMinutes\":40}").andExpect(status().isConflict());

		String retro = "{\"actual\":\"  해 봤다 \",\"outputLink\":\"https://github.com/x\",\"difficulty\":\"\","
				+ "\"retryIntent\":4}";
		long after = jsonLong(saveRetro(id, retro).andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("COMPLETED"))
				.andExpect(jsonPath("$.beforeSnapshotId").value(before))
				.andExpect(jsonPath("$.retrospective.actual").value("해 봤다"))
				.andExpect(jsonPath("$.retrospective.outputLink").value("https://github.com/x"))
				.andExpect(jsonPath("$.retrospective.difficulty").doesNotExist())
				.andExpect(jsonPath("$.retrospective.retryIntent").value(4)), "afterSnapshotId");
		assertThat(after).isNotIn(before, snapshotId);
		assertThat(jdbc.queryForObject("SELECT period_start FROM analysis_snapshot WHERE id = ?", String.class,
				after)).isEqualTo("2026-11-01");

		saveRetro(id, retro).andExpect(status().isOk()).andExpect(jsonPath("$.afterSnapshotId").value(after)); // 재시도
		saveRetro(id, "{\"actual\":\"다른 내용\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_IN_PROGRESS"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM retrospective WHERE experiment_id = ?", Long.class, id))
				.isOne();
		changeStatus(id, "{\"status\":\"STOPPED\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("INVALID_STATUS_TRANSITION"));
	}

	@Test
	void 분석이_없으면_최근_14일로_시작한다() throws Exception {
		jdbc.update("DELETE FROM analysis_score");
		jdbc.update("DELETE FROM analysis_evidence");
		jdbc.update("DELETE FROM analysis_snapshot");
		sqlSession.clearCache();
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		long before = jsonLong(changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk()),
				"beforeSnapshotId");
		java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul"));
		assertThat(jdbc.queryForObject("SELECT period_start FROM analysis_snapshot WHERE id = ?", String.class,
				before)).isEqualTo(today.minusDays(13).toString());
	}

	@Test
	void 중단은_진행_중일_때만이고_완료는_회고로만_한다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		changeStatus(id, "{\"status\":\"STOPPED\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("INVALID_STATUS_TRANSITION"));
		saveRetro(id, "{\"actual\":\"해 봤다\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_IN_PROGRESS"));
		changeStatus(id, "{\"status\":\"COMPLETED\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("RETROSPECTIVE_REQUIRED"));
		changeStatus(id, "{\"status\":\"DONE\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_STATUS"));

		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		changeStatus(id, "{\"status\":\"PLANNED\"}").andExpect(status().isConflict());
		changeStatus(id, "{\"status\":\"STOPPED\",\"stopReason\":\"  시간이 없었다 \"}").andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("STOPPED"))
				.andExpect(jsonPath("$.stopReason").value("시간이 없었다"))
				.andExpect(jsonPath("$.afterSnapshotId").doesNotExist());
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isConflict());
		saveRetro(id, "{\"actual\":\"해 봤다\"}").andExpect(status().isConflict());
	}

	@Test
	void 회고_입력을_검사하고_남의_실험은_404() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		saveRetro(id, "{\"actual\":\" \",\"outputLink\":\"ftp://x\",\"retryIntent\":6}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.fieldErrors.length()").value(3));
		saveRetro(id, "{\"actual\":\"" + "가".repeat(2001) + "\"}").andExpect(status().isBadRequest());
		changeStatus(id, "{\"status\":\"STOPPED\",\"stopReason\":\"" + "가".repeat(256) + "\"}")
				.andExpect(status().isBadRequest());

		jdbc.update("UPDATE experiment SET owner_id = (SELECT id FROM users WHERE login_id = 'other') WHERE id = ?",
				id);
		sqlSession.clearCache();
		saveRetro(id, "{\"actual\":\"해 봤다\"}").andExpect(status().isNotFound());
		changeStatus(id, "{\"status\":\"STOPPED\"}").andExpect(status().isNotFound());
	}

	// ---- '후' 분석 다시 만들기 (POST /api/experiments/{id}/after-snapshot) ----

	@Test
	void 완료한_뒤_기록한_경험과_체크아웃은_후_분석을_다시_만들어야_비교에_들어간다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		long before = jsonLong(changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk()),
				"beforeSnapshotId");
		long oldAfter = jsonLong(saveRetro(id, "{\"actual\":\"해 봤다\",\"retryIntent\":4}").andExpect(status().isOk()),
				"afterSnapshotId");
		int oldCount = evidenceCount(oldAfter);

		// 완료한 뒤에 실험한 일을 경험으로 남기고 체크아웃한다 (둘 다 오늘)
		String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
		long e2 = id(mockMvc.perform(post("/api/experiences").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"doneDate\":\"" + today + "\",\"type\":\"SELF\",\"task\":\"실험한 일 기록\","
						+ "\"competencies\":[{\"competencyId\":1,\"level\":2}]}"))
				.andExpect(status().isCreated()));
		mockMvc.perform(post("/api/checkins").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"experienceId\":" + e2 + ",\"jobRoleId\":1,\"reason\":\"OTHER\",\"retryIntent\":5,"
						+ "\"doneDate\":\"" + today + "\"}"))
				.andExpect(status().isCreated());

		sqlSession.clearCache(); // jdbc 로 바뀐 상태를 MyBatis 1차 캐시가 가리지 않게
		// 고정된 '후' 분석은 새 기록을 모르고, 오래됐다고만 표시된다
		mockMvc.perform(get("/api/analyses/" + oldAfter)).andExpect(jsonPath("$.status").value("STALE"));
		assertThat(evidenceCount(oldAfter)).isEqualTo(oldCount);

		long newAfter = jsonLong(rebuildAfter(id).andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("COMPLETED"))
				.andExpect(jsonPath("$.beforeSnapshotId").value(before))
				.andExpect(jsonPath("$.retrospective.actual").value("해 봤다")), "afterSnapshotId");
		assertThat(newAfter).isNotEqualTo(oldAfter);
		assertThat(evidenceCount(newAfter)).isGreaterThan(oldCount); // 새 경험이 점수 근거에 들어왔다
		mockMvc.perform(get("/api/analyses/" + newAfter)).andExpect(jsonPath("$.status").value("CURRENT"));
		assertThat(jdbc.queryForObject("SELECT period_start FROM analysis_snapshot WHERE id = ?", String.class,
				newAfter)).isEqualTo("2026-11-01"); // 회고 때와 같이 시작 때 분석의 시작일부터
		mockMvc.perform(get("/api/experiments/" + id)).andExpect(jsonPath("$.afterSnapshotId").value(newAfter));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM retrospective WHERE experiment_id = ?", Long.class, id))
				.isOne();
	}

	@Test
	void 후_분석이_이미_오늘_기준_CURRENT면_다시_눌러도_새로_만들지_않는다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		long after = jsonLong(saveRetro(id, "{\"actual\":\"해 봤다\"}").andExpect(status().isOk()), "afterSnapshotId");
		long snapshots = snapshotCount();

		// 회고 직후는 이미 오늘 기준 CURRENT 라 그대로
		rebuildAfter(id).andExpect(status().isOk()).andExpect(jsonPath("$.afterSnapshotId").value(after));
		assertThat(snapshotCount()).isEqualTo(snapshots);

		// 기록이 늘어 STALE 이 되면 한 번만 새로 만들고, 연달아 누른 두 번째는 그대로
		jdbc.update("UPDATE analysis_snapshot SET status = 'STALE' WHERE id = ?", after);
		sqlSession.clearCache();
		long rebuilt = jsonLong(rebuildAfter(id).andExpect(status().isOk()), "afterSnapshotId");
		assertThat(rebuilt).isNotEqualTo(after);
		assertThat(snapshotCount()).isEqualTo(snapshots + 1);
		rebuildAfter(id).andExpect(status().isOk()).andExpect(jsonPath("$.afterSnapshotId").value(rebuilt));
		assertThat(snapshotCount()).isEqualTo(snapshots + 1);
	}

	@Test
	void 완료하지_않은_실험은_후_분석을_다시_만들_수_없다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		rebuildAfter(id).andExpect(status().isConflict()) // PLANNED
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_COMPLETED"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		long snapshots = snapshotCount();
		rebuildAfter(id).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_COMPLETED"))
				.andExpect(jsonPath("$.message").value("완료한 실험만 '후' 분석을 다시 만들 수 있어요."));
		changeStatus(id, "{\"status\":\"STOPPED\"}").andExpect(status().isOk());
		rebuildAfter(id).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_COMPLETED"));
		assertThat(snapshotCount()).isEqualTo(snapshots);
	}

	@Test
	void 남의_실험이나_없는_실험은_후_분석을_다시_만들_수_없다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		saveRetro(id, "{\"actual\":\"해 봤다\"}").andExpect(status().isOk());
		jdbc.update("UPDATE experiment SET owner_id = (SELECT id FROM users WHERE login_id = 'other') WHERE id = ?",
				id);
		sqlSession.clearCache();
		rebuildAfter(id).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_FOUND"));
		rebuildAfter(id + 9999).andExpect(status().isNotFound());
	}

	@Test
	void 완료한_뒤_경험만_기록해도_후_분석은_오래된_것이라_다시_만들면_근거가_늘어난다() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		long oldAfter = jsonLong(saveRetro(id, "{\"actual\":\"해 봤다\"}").andExpect(status().isOk()),
				"afterSnapshotId");
		int oldCount = evidenceCount(oldAfter);
		mockMvc.perform(get("/api/analyses/" + oldAfter)).andExpect(jsonPath("$.status").value("CURRENT"));

		// 체크아웃 없이 경험만 오늘 날짜로 남긴다 (역량 1 은 직무 1 과 이어진다)
		String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Seoul")).toString();
		mockMvc.perform(post("/api/experiences").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"doneDate\":\"" + today + "\",\"type\":\"SELF\",\"task\":\"실험한 일 기록\","
						+ "\"competencies\":[{\"competencyId\":1,\"level\":2}]}"))
				.andExpect(status().isCreated());

		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + oldAfter)).andExpect(jsonPath("$.status").value("STALE"));
		long newAfter = jsonLong(rebuildAfter(id).andExpect(status().isOk()), "afterSnapshotId");
		assertThat(newAfter).isNotEqualTo(oldAfter);
		assertThat(evidenceCount(newAfter)).isGreaterThan(oldCount);
	}

	@Test
	void 후_분석을_다시_만들어도_이전에_받은_회고_코칭은_그대로_보인다() throws Exception {
		long[] x = completedExperiment();
		answer(coaching("RETRO-" + x[1], "EXP-" + x[2]));
		long job = id(postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "retro-rebuild")
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));
		long oldAfter = jdbc.queryForObject("SELECT after_snapshot_id FROM experiment WHERE id = ?", Long.class, x[0]);

		jdbc.update("UPDATE analysis_snapshot SET status = 'STALE' WHERE id = ?", oldAfter);
		sqlSession.clearCache();
		long newAfter = jsonLong(rebuildAfter(x[0]).andExpect(status().isOk()), "afterSnapshotId");
		assertThat(newAfter).isNotEqualTo(oldAfter);

		// 실험의 '후' 분석이 바뀌어도 코칭은 실험 id 로 실험을 찾아 숨기지 않는다
		mockMvc.perform(get("/api/ai-jobs/" + job)).andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.error").doesNotExist())
				.andExpect(jsonPath("$.result.experimentId").value(x[0]))
				.andExpect(jsonPath("$.result.claims[0].evidenceIds[0]").value("RETRO-" + x[1]));

		// 다시 만든 뒤에 도는 대기 작업도 작업이 가리킨 분석(옛 '후' 분석)으로 실험을 찾는다
		assertThat(retroPrompt.build(tester, x[0], oldAfter).experimentId()).isEqualTo(x[0]);
		// experimentId 가 없는 옛 작업은 분석으로 찾으므로 바뀐 분석으로는 못 찾는다 (옛 분석이 가리키는 실험이 없다)
		org.junit.jupiter.api.Assertions.assertThrows(com.ssafy.jobslab.global.error.ApiException.class,
				() -> retroPrompt.build(tester, null, oldAfter));
		assertThat(retroPrompt.build(tester, null, newAfter).experimentId()).isEqualTo(x[0]);
	}

	// ---- 회고 결과물 링크 여러 개 (최대 5개) ----

	/** 만들어 시작까지 한 실험 id. */
	long startedExperiment() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"실험\",\"budgetMinutes\":30}"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		return id;
	}

	@Test
	void 회고_링크_세_개는_순서대로_저장되고_outputLink는_첫_링크다() throws Exception {
		long id = startedExperiment();
		// outputLinks 가 있으면 outputLink 보다 이긴다. 공백은 지우고 빈 항목은 버린다.
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLink\":\"https://ignored.example.com\","
				+ "\"outputLinks\":[\" https://github.com/a \",\"\",\"https://blog.example.com/b\",\"   \",\"http://c.example.com\"]}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(3))
				.andExpect(jsonPath("$.retrospective.outputLinks[0]").value("https://github.com/a"))
				.andExpect(jsonPath("$.retrospective.outputLinks[1]").value("https://blog.example.com/b"))
				.andExpect(jsonPath("$.retrospective.outputLinks[2]").value("http://c.example.com"))
				.andExpect(jsonPath("$.retrospective.outputLink").value("https://github.com/a"));
		assertThat(jdbc.queryForObject("SELECT output_link FROM retrospective WHERE experiment_id = ?", String.class,
				id)).isEqualTo("https://github.com/a");
		mockMvc.perform(get("/api/experiments/" + id)).andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks[1]").value("https://blog.example.com/b"))
				.andExpect(jsonPath("$.retrospective.outputLink").value("https://github.com/a"));
		mockMvc.perform(get("/api/experiments")).andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].retrospective.outputLinks.length()").value(3));
	}

	@Test
	void 예전_단일_outputLink_요청도_한_개짜리_목록으로_저장된다() throws Exception {
		long id = startedExperiment();
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLink\":\"https://github.com/x\"}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(1))
				.andExpect(jsonPath("$.retrospective.outputLinks[0]").value("https://github.com/x"))
				.andExpect(jsonPath("$.retrospective.outputLink").value("https://github.com/x"));
	}

	@Test
	void 지금_화면_요청처럼_outputLink와_outputLinks를_같이_보내도_목록이_이긴다() throws Exception {
		long id = startedExperiment();
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLink\":\"https://a.example.com\","
				+ "\"outputLinks\":[\"https://a.example.com\",\"https://b.example.com\"]}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(2))
				.andExpect(jsonPath("$.retrospective.outputLinks[1]").value("https://b.example.com"));
	}

	@Test
	void outputLinks가_있으면_쓰지_않는_outputLink는_형식이_틀려도_검사하지_않는다() throws Exception {
		long id = startedExperiment();
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://a.example.com\"],\"outputLink\":\"옛 값\"}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(1))
				.andExpect(jsonPath("$.retrospective.outputLinks[0]").value("https://a.example.com"))
				.andExpect(jsonPath("$.retrospective.outputLink").value("https://a.example.com"));
	}

	@Test
	void outputLinks가_없으면_outputLink는_계속_형식을_검사한다() throws Exception {
		long id = startedExperiment();
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLink\":\"옛 값\"}").andExpect(status().isBadRequest());
	}

	@Test
	void 링크가_없으면_outputLinks는_빈_배열이고_outputLink는_없다() throws Exception {
		long id = startedExperiment();
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLink\":\"\",\"outputLinks\":[\"\",\" \"]}")
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks").isArray())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(0))
				.andExpect(jsonPath("$.retrospective.outputLink").doesNotExist());
		assertThat(jdbc.queryForObject("SELECT output_link FROM retrospective WHERE experiment_id = ?", String.class,
				id)).isNull();
	}

	@Test
	void 링크가_여섯_개면_400이고_빈_항목은_세지_않는다() throws Exception {
		long id = startedExperiment();
		String six = "[\"https://1.example.com\",\"https://2.example.com\",\"https://3.example.com\","
				+ "\"https://4.example.com\",\"https://5.example.com\",\"https://6.example.com\"]";
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":" + six + "}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.fieldErrors.length()").value(1))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("outputLinks"))
				.andExpect(jsonPath("$.fieldErrors[0].reason").value("결과물 링크는 최대 5개까지 적을 수 있어요."));
		// 6개 중 빈 항목이 섞여 실제 링크가 5개면 통과한다
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://1.example.com\",\"\",\"https://2.example.com\","
				+ "\"https://3.example.com\",\"https://4.example.com\",\"https://5.example.com\"]}")
				.andExpect(status().isOk()).andExpect(jsonPath("$.retrospective.outputLinks.length()").value(5));
	}

	@Test
	void 두_번째_링크가_주소_형식이_아니면_그_항목_이름으로_400() throws Exception {
		long id = startedExperiment();
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://ok.example.com\",\"ftp://bad\"]}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
				.andExpect(jsonPath("$.fieldErrors.length()").value(1))
				.andExpect(jsonPath("$.fieldErrors[0].field").value("outputLinks[1]"))
				.andExpect(jsonPath("$.fieldErrors[0].reason").value("http:// 또는 https:// 로 시작하는 주소를 적어 주세요."));
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://ok.example.com/" + "a".repeat(500) + "\"]}")
				.andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.fieldErrors[0].field").value("outputLinks[0]"));
	}

	@Test
	void 링크_칸이_비어_있는_옛_회고_행도_outputLinks로_돌려준다() throws Exception {
		long id = startedExperiment();
		jdbc.update("UPDATE experiment SET status = 'COMPLETED' WHERE id = ?", id);
		jdbc.update("INSERT INTO retrospective (experiment_id, actual, output_link) VALUES (?, '옛 회고', 'https://old.example.com')",
				id);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/experiments/" + id)).andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(1))
				.andExpect(jsonPath("$.retrospective.outputLinks[0]").value("https://old.example.com"))
				.andExpect(jsonPath("$.retrospective.outputLink").value("https://old.example.com"));
		// 옛 행에 같은 내용으로 다시 저장해도 재시도(200)로 본다
		saveRetro(id, "{\"actual\":\"옛 회고\",\"outputLink\":\"https://old.example.com\"}")
				.andExpect(status().isOk());
	}

	@Test
	void 같은_링크_목록으로_다시_저장하면_200_다르거나_순서가_다르면_409() throws Exception {
		long id = startedExperiment();
		String body = "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://a.example.com\",\"https://b.example.com\"]}";
		saveRetro(id, body).andExpect(status().isOk());
		saveRetro(id, body).andExpect(status().isOk())
				.andExpect(jsonPath("$.retrospective.outputLinks.length()").value(2));
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://a.example.com\",\"https://c.example.com\"]}")
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_IN_PROGRESS"));
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLinks\":[\"https://b.example.com\",\"https://a.example.com\"]}")
				.andExpect(status().isConflict());
		saveRetro(id, "{\"actual\":\"해 봤다\",\"outputLink\":\"https://a.example.com\"}")
				.andExpect(status().isConflict());
	}

	// ---- W2-02 회고 코칭 (RETRO) ----

	/** 시작 → 새 경험(역량 1) → 회고 저장까지 한 실험. [실험 id, 회고 id, 새 경험 id] */
	long[] completedExperiment() throws Exception {
		long id = id(create("{\"jobRoleId\":1,\"task\":\"회원 API 페이지네이션\",\"budgetMinutes\":30,"
				+ "\"expectedOutput\":\"PR 링크\",\"criterion\":\"page 를 받는다\"}"));
		changeStatus(id, "{\"status\":\"IN_PROGRESS\"}").andExpect(status().isOk());
		long e2 = insertExperience(tester, "2026-11-20", "페이지네이션 붙이기");
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 2)", e2);
		saveRetro(id, "{\"actual\":\"생각보다 오래 걸렸다\",\"outputLink\":\"https://github.com/secret-repo\","
				+ "\"difficulty\":\"쿼리\",\"retryIntent\":4}").andExpect(status().isOk());
		long retroId = jdbc.queryForObject("SELECT id FROM retrospective WHERE experiment_id = ?", Long.class, id);
		return new long[] { id, retroId, e2 };
	}

	String coaching(String... ids) {
		String quoted = String.join("\", \"", ids);
		return """
				{"summary": "계획보다 오래 걸렸지만 끝까지 해 봤습니다.",
				 "claims": [{"text": "결과물을 남겼고 다시 하고 싶은 정도가 높습니다.", "evidenceIds": ["%s"]}],
				 "nextActions": ["정렬 조건도 붙여 보기", "  ", "쿼리 실행 계획 읽어 보기"]}""".formatted(quoted);
	}

	@Test
	void 회고_코칭은_완료한_실험의_회고와_새_근거로_만들고_링크_주소와_이름은_보내지_않는다() throws Exception {
		long[] x = completedExperiment();
		answer(coaching("RETRO-" + x[1], "EXP-" + x[2]));

		postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "retro-1")
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.feature").value("RETRO"))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.experimentId").value(x[0]))
				.andExpect(jsonPath("$.result.claims[0].evidenceIds[0]").value("RETRO-" + x[1]))
				.andExpect(jsonPath("$.result.claims[0].evidenceIds[1]").value("EXP-" + x[2]))
				.andExpect(jsonPath("$.result.nextActions.length()").value(2))
				.andExpect(jsonPath("$.result.promptVersion").value("retro-v1"));
		// 알림에서 회고 화면으로 이동할 수 있게 대상 실험 id 를 작업 행에 남긴다 (WD-01)
		assertThat(jdbc.queryForObject("SELECT experiment_id FROM ai_job WHERE feature = 'RETRO'", Long.class)).isEqualTo(x[0]);

		ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), prompt.capture());
		assertThat(prompt.getValue()).contains("RETRO-" + x[1], "EXP-" + x[2], "생각보다 오래 걸렸다", "\"hasOutputLink\":true")
				.doesNotContain("secret-repo", "홍길동", "tester")
				.doesNotContain("EXP-" + e1 + "\""); // 실험 전부터 있던 근거는 새 근거가 아니다

		postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "retro-1") // 같은 키 → 같은 작업
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	@Test
	void 실행_중인_작업에_같은_키로_다시_요청하면_같은_작업을_주고_새_작업도_모델_호출도_없다() throws Exception {
		long[] x = completedExperiment();
		answer(coaching("RETRO-" + x[1], "EXP-" + x[2]));
		long first = id(postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "running"));
		// 화면의 [결과 다시 보기]처럼 작업이 RUNNING 인 동안 같은 키로 다시 요청한다.
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", first);
		sqlSession.clearCache();
		int rows = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class);

		long again = id(postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "running").andExpect(jsonPath("$.status").value("RUNNING"))
				.andExpect(jsonPath("$.finishedAt").doesNotExist()));

		assertThat(again).isEqualTo(first);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isEqualTo(rows); // 새 작업도 하루 한도 소모도 없다
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	@Test
	void 회고_코칭이_새_근거가_아닌_id를_쓰면_한번_더_묻고_또_틀리면_FAILED() throws Exception {
		long[] x = completedExperiment();
		answer(coaching("EXP-" + e1));
		long job = id(postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "retro-bad")
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT")));
		verify(aiChatClient, times(2)).complete(anyString(), anyString());
		assertThat(job).isPositive();
	}

	@Test
	void 회고_코칭_요청_검사() throws Exception {
		postJob("{\"feature\":\"RETRO\"}", "r-0").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_REQUIRED"));
		long planned = id(create("{\"jobRoleId\":1,\"task\":\"계획만\",\"budgetMinutes\":30}"));
		postJob("{\"feature\":\"RETRO\",\"experimentId\":" + planned + "}", "r-1")
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("RETROSPECTIVE_REQUIRED"));
		postJob("{\"feature\":\"RETRO\",\"experimentId\":987654}", "r-2").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_FOUND"));

		long[] x = completedExperiment();
		answer(coaching("RETRO-" + x[1]));
		postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "r-3").andExpect(status().isAccepted());
		postJob("{\"feature\":\"RETRO\",\"experimentId\":" + planned + "}", "r-3") // 같은 키, 다른 실험
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		requestExperiment("r-3").andExpect(status().isConflict());
	}

	@Test
	@org.springframework.security.test.context.support.WithMockUser(username = "other")
	void 남의_실험은_회고_코칭을_요청할_수_없다() throws Exception {
		long theirs = jdbc.queryForObject("SELECT id FROM users WHERE login_id = 'tester'", Long.class);
		jdbc.update("INSERT INTO experiment (owner_id, job_role_id, task, budget_minutes, status)"
				+ " VALUES (?, 1, '남의 실험', 30, 'COMPLETED')", theirs);
		long id = jdbc.queryForObject("SELECT MAX(id) FROM experiment", Long.class);
		postJob("{\"feature\":\"RETRO\",\"experimentId\":" + id + "}", "o-1").andExpect(status().isNotFound());
	}

	@Test
	void 실험을_지우면_회고_코칭도_보여_주지_않는다() throws Exception {
		long[] x = completedExperiment();
		answer(coaching("RETRO-" + x[1]));
		long job = id(postJob("{\"feature\":\"RETRO\",\"experimentId\":" + x[0] + "}", "r-del")
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(delete("/api/experiments/" + x[0]).with(this::realCsrf)).andExpect(status().isNoContent());
		mockMvc.perform(get("/api/ai-jobs/" + job)).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("EXPERIMENT_NOT_FOUND"))
				.andExpect(jsonPath("$.result").doesNotExist());
	}

	@Test
	void 공고_문장_근거는_요구_문장_id와_함께_공고_id를_준다() throws Exception {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition) "
				+ "VALUES ('MANUAL', '백엔드 신입', '회사', ?, 'ANY')", ROLE);
		long posting = jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, review_status)"
				+ " VALUES (?, 1, 'REQUIRED', 'REST API 설계 경험', 'APPROVED')", posting);
		long requirement = jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
		answer(good().replace("\"CHK-" + checkin + "\"", "\"REQ-" + requirement + "\""));
		long jobId = id(requestExperiment("k-req").andExpect(jsonPath("$.status").value("SUCCEEDED")));

		mockMvc.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(jobId)))
				.andExpect(jsonPath("$.content[1].evidence[0].sourceType").value("POSTING"))
				.andExpect(jsonPath("$.content[1].evidence[0].sourceId").value(requirement))
				.andExpect(jsonPath("$.content[1].evidence[0].postingId").value(posting));
	}

	// ---- 도우미 ----

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(content, 150));
	}

	String good() {
		return """
				{"proposals": [
				  {"task": "회원 API 에 페이지네이션 붙이기", "reason": "API 경험을 한 번 더 확인합니다.",
				   "budgetMinutes": 60, "expectedOutput": "PR 링크", "criterion": "목록 API 가 page 를 받는다",
				   "retroQuestion": "다시 하고 싶었나요?", "evidenceIds": ["EXP-%d"]},
				  {"task": "쿼리 실행 계획 읽어 보기", "reason": "데이터 쪽 흥미를 확인합니다.",
				   "budgetMinutes": 30, "expectedOutput": "메모 한 장", "criterion": "느린 쿼리 1개 설명",
				   "retroQuestion": "어려웠던 점은?", "evidenceIds": ["CHK-%d"]}
				]}""".formatted(e1, checkin);
	}

	String overTime() {
		return good().replace("\"budgetMinutes\": 60", "\"budgetMinutes\": 100");
	}

	String unknownEvidence() {
		return good().replace("EXP-" + e1, "EXP-987654");
	}

	ResultActions requestExperiment(String key) throws Exception {
		return postJob("{\"feature\":\"EXPERIMENT\",\"snapshotId\":" + snapshotId + ",\"jobRoleId\":" + ROLE + "}",
				key);
	}

	ResultActions postJob(String body, String key) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs").with(this::realCsrf).header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	long firstProposal(long jobId) throws Exception {
		JsonNode body = objectMapper.readTree(mockMvc
				.perform(get("/api/experiment-proposals").param("aiJobId", String.valueOf(jobId)))
				.andReturn().getResponse().getContentAsString());
		return body.get("content").get(0).get("id").asLong();
	}

	ResultActions accept(long proposalId, String body) throws Exception {
		return mockMvc.perform(post("/api/experiment-proposals/" + proposalId + "/accept").with(this::realCsrf)
				.header("Idempotency-Key", "accept-" + proposalId)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions create(String body) throws Exception {
		return mockMvc.perform(post("/api/experiments").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions update(long id, String body) throws Exception {
		return mockMvc.perform(patch("/api/experiments/" + id).with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions changeStatus(long id, String body) throws Exception {
		return mockMvc.perform(patch("/api/experiments/" + id + "/status").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions saveRetro(long id, String body) throws Exception {
		return mockMvc.perform(put("/api/experiments/" + id + "/retrospective").with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions rebuildAfter(long id) throws Exception {
		return mockMvc.perform(post("/api/experiments/" + id + "/after-snapshot").with(this::realCsrf));
	}

	/** 분석 하나에서 직무 1 의 근거 개수. */
	int evidenceCount(long snapshot) throws Exception {
		JsonNode scores = objectMapper.readTree(mockMvc.perform(get("/api/analyses/" + snapshot))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).get("scores");
		for (JsonNode s : scores) {
			if (s.get("jobRoleId").asLong() == ROLE) return s.get("evidenceCount").asInt();
		}
		throw new IllegalStateException("직무 " + ROLE + " 점수가 없다");
	}

	long snapshotCount() {
		return jdbc.queryForObject("SELECT COUNT(*) FROM analysis_snapshot WHERE user_id = ?", Long.class, tester);
	}

	long jsonLong(ResultActions result, String field) throws Exception {
		return objectMapper.readTree(result.andReturn().getResponse().getContentAsString()).get(field).asLong();
	}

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

}
