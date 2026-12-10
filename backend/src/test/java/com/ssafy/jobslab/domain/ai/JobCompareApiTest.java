package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.domain.ai.service.AiJobRecovery;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;

import tools.jackson.databind.ObjectMapper;

/**
 * D4 직무 비교 (JOB_COMPARE, job-compare-v1). 모델 호출은 가짜(AiChatClient mock)라 실제 GMS 를 부르지 않는다.
 * 직무 r1 < r2 이고 r3 은 근거가 없다. r1·r2 는 능력단위 하나(공통)를 함께 가진다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class JobCompareApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	ObjectMapper objectMapper;

	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	@Autowired
	AiJobRecovery recovery;

	@Autowired
	AiJobMapper aiJobMapper;

	@MockitoBean
	AiChatClient aiChatClient;

	long tester;
	long r1;
	long r2;
	long r3;
	long ncs1; // r1 만
	long ncsShared; // r1·r2 둘 다
	long ncs2; // r2 만
	long base1;
	long base2;
	long req1; // r1 공고, 기술 Spring
	long req2; // r2 공고, 기술 Python

	@BeforeEach
	void setUp() {
		tester = insertUser("tester");
		r1 = role("비교A");
		r2 = role("비교B");
		r3 = role("근거없음");
		ncs1 = ncs(r1, "서버 설계", "서버 프로그램의 구조를 설계하는 단위");
		ncsShared = ncs(r1, "공통 단위", "자료를 다루는 공통 단위");
		jdbc.update("INSERT INTO role_competency (job_role_id, competency_id) VALUES (?, (SELECT MAX(id) FROM competency))", r2);
		ncs2 = ncs(r2, "자료 분석", "모은 자료에서 의미를 찾는 단위");
		base1 = baseline(r1, "데이터베이스 구현", "테이블을 설계한다");
		base2 = baseline(r2, "통계 기초", "표본을 이해한다");
		req1 = requirement(posting(r1), "REQUIRED", "Spring 으로 API 를 만들어 본 분", skill("Spring"));
		req2 = requirement(posting(r2), "REQUIRED", "Python 으로 자료를 다뤄 본 분", skill("Python"));
	}

	@Test
	void 비교는_항목_세_개와_기준선과_근거_원문을_주고_작은_id가_a다() throws Exception {
		answer(good());
		long jobId = id(request(r2, r1, "k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))); // 큰 id 를 먼저 보내도 정렬한다

		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.feature").value("JOB_COMPARE"))
				.andExpect(jsonPath("$.result.jobRoles[0].key").value("a"))
				.andExpect(jsonPath("$.result.jobRoles[0].id").value(r1))
				.andExpect(jsonPath("$.result.jobRoles[1].id").value(r2))
				.andExpect(jsonPath("$.result.summary").value("두 직무는 일하는 대상이 달라요."))
				.andExpect(jsonPath("$.result.items.length()").value(3))
				.andExpect(jsonPath("$.result.items[0].aspect").value("WORK"))
				.andExpect(jsonPath("$.result.items[0].label").value("하는 일"))
				.andExpect(jsonPath("$.result.items[1].label").value("필요한 역량"))
				.andExpect(jsonPath("$.result.items[2].aspect").value("POSTING"))
				.andExpect(jsonPath("$.result.items[2].label").value("공고가 요구하는 것"))
				.andExpect(jsonPath("$.result.items[0].a.evidenceIds[0]").value("NCS-" + ncs1))
				.andExpect(jsonPath("$.result.items[0].b.evidenceIds[0]").value("NCS-" + ncsShared)) // 공통 id 는 b 도 쓸 수 있다
				.andExpect(jsonPath("$.result.uncertainties.length()").value(0))
				.andExpect(jsonPath("$.result.baseline.label").value("신입 기준선"))
				.andExpect(jsonPath("$.result.baseline.a[0]").value("BASE-" + base1))
				.andExpect(jsonPath("$.result.baseline.b[0]").value("BASE-" + base2))
				.andExpect(jsonPath("$.result.evidence['NCS-" + ncs1 + "'].type").value("NCS"))
				.andExpect(jsonPath("$.result.evidence['NCS-" + ncs1 + "'].title").value("서버 설계"))
				.andExpect(jsonPath("$.result.evidence['NCS-" + ncs1 + "'].text").value("서버 프로그램의 구조를 설계하는 단위"))
				.andExpect(jsonPath("$.result.evidence['BASE-" + base1 + "'].type").value("BASE"))
				.andExpect(jsonPath("$.result.evidence['BASE-" + base2 + "'].text").value("표본을 이해한다"))
				.andExpect(jsonPath("$.result.evidence['REQ-" + req1 + "'].title").value("Spring"))
				.andExpect(jsonPath("$.result.evidence['REQ-" + req2 + "'].type").value("REQ"))
				.andExpect(jsonPath("$.result.input").doesNotExist()); // 저장해 둔 요청 입력이 결과에 새지 않는다
		assertThat(jdbc.queryForObject("SELECT job_role_id FROM ai_job WHERE id = ?", Long.class, jobId)).isEqualTo(r1);
		assertThat(jdbc.queryForObject("SELECT prompt_version FROM ai_job WHERE id = ?", String.class, jobId))
				.isEqualTo("job-compare-v1");
		assertThat(jdbc.queryForObject("SELECT validated FROM ai_result WHERE ai_job_id = ?", Boolean.class, jobId)).isTrue();
	}

	@Test
	void 모델에는_두_직무의_근거만_data로_보낸다() throws Exception {
		answer(good());
		request(r1, r2, "k1");
		ArgumentCaptor<String> system = ArgumentCaptor.forClass(String.class);
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(system.capture(), userPrompt.capture());
		assertThat(system.getValue()).contains("<data>", "WORK, COMPETENCY, POSTING");
		assertThat(userPrompt.getValue()).contains("<data>", "NCS-" + ncs1, "NCS-" + ncs2, "BASE-" + base1,
				"REQ-" + req2, "서버 프로그램의 구조를 설계하는 단위", "\"key\":\"a\"", "\"key\":\"b\"");
	}

	@Test
	void 순서를_바꾼_같은_쌍은_같은_입력이고_새_키는_다시_받기라_AI를_새로_부른다() throws Exception {
		answer(good());
		long first = id(request(r1, r2, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED")));
		long second = id(request(r2, r1, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED")));

		assertThat(second).isNotEqualTo(first);
		assertThat(jdbc.queryForObject("SELECT input_hash FROM ai_job WHERE id = ?", String.class, second))
				.isEqualTo(jdbc.queryForObject("SELECT input_hash FROM ai_job WHERE id = ?", String.class, first));
		verify(aiChatClient, times(2)).complete(anyString(), anyString()); // 캐시를 쓰지 않는다: 새 키는 계약의 "다시 받기"(새 답, 한도 +1)
		mockMvc.perform(get("/api/ai-jobs/" + second))
				.andExpect(jsonPath("$.result.jobRoles[0].id").value(r1))
				.andExpect(jsonPath("$.result.items.length()").value(3))
				.andExpect(jsonPath("$.result.input").doesNotExist());
	}

	@Test
	void 직무가_둘이_아니거나_같으면_400_JOB_COMPARE_INVALID() throws Exception {
		for (String ids : List.of("", ",\"jobRoleIds\":null", ",\"jobRoleIds\":[" + r1 + "]",
				",\"jobRoleIds\":[" + r1 + "," + r2 + "," + r3 + "]", ",\"jobRoleIds\":[" + r1 + "," + r1 + "]",
				",\"jobRoleIds\":[" + r1 + ",null]", ",\"jobRoleIds\":[]", ",\"jobRoleIds\":[0," + r1 + "]")) {
			postJob("{\"feature\":\"JOB_COMPARE\"" + ids + "}", "k" + ids.hashCode()).andExpect(status().isBadRequest())
					.andExpect(jsonPath("$.code").value("JOB_COMPARE_INVALID"))
					.andExpect(jsonPath("$.message").value("서로 다른 직무 두 개를 골라 주세요."));
		}
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 없는_직무는_404_근거나_공고_요구가_없는_직무는_409이고_작업을_만들지_않는다() throws Exception {
		long noPosting = role("공고없음"); // 능력단위·기준선은 있지만 공고 요구(REQ)가 없다: POSTING 칸을 쓸 수 없다
		ncs(noPosting, "화면 구현", "화면을 만드는 단위");
		baseline(noPosting, "화면 설계", "화면을 그린다");
		request(r1, 999999, "k1").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
		request(r1, r3, "k2").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("JOB_COMPARE_EVIDENCE_EMPTY"))
				.andExpect(jsonPath("$.message").value("비교할 근거가 없는 직무가 있어요."));
		request(r3, r2, "k3").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("JOB_COMPARE_EVIDENCE_EMPTY"));
		request(r1, noPosting, "k4").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("JOB_COMPARE_EVIDENCE_EMPTY"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 하루_한도에_센다() throws Exception {
		for (int i = 0; i < 20; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key) VALUES (?, 'BRIEFING', 'FAILED', ?)",
					tester, "seed-" + i);
		}
		sqlSession.clearCache();
		request(r1, r2, "k1").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"))
				.andExpect(jsonPath("$.message").value("오늘 AI 요청 한도(20회)를 다 썼어요. 직무 목록과 직무 상세는 계속 볼 수 있어요."));
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 같은_키와_같은_쌍은_같은_작업이고_다른_쌍이면_409() throws Exception {
		answer(good());
		long first = id(request(r1, r2, "same"));
		long second = id(request(r2, r1, "same")); // 순서만 다른 같은 쌍
		assertThat(second).isEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isEqualTo(1);

		request(r1, r3, "same").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		request(r2, r3, "same").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		// 다른 기능에 쓴 키도 같다
		postJob("{\"feature\":\"POSTING_HELPER\",\"postingId\":1}", "same").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 성공한_뒤에도_같은_키로_다시_받으면_결과를_돌려주고_입력_칸이_덮여도_쌍을_알아본다() throws Exception {
		answer(good());
		long first = id(request(r1, r2, "same"));
		// 결과로 덮인 뒤에는 입력 대신 결과의 jobRoles 로 쌍을 비교한다
		request(r1, r2, "same").andExpect(jsonPath("$.id").value(first)).andExpect(jsonPath("$.result.items.length()").value(3));
		request(r1, r3, "same").andExpect(status().isConflict());
	}

	@Test
	void 인용_규칙을_두_번_어기면_한_번_다시_부르고_FAILED_AI_INVALID_OUTPUT() throws Exception {
		answer(unknownId()); // 입력에 없는 id
		long jobId = id(request(r1, r2, "k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT")));
		verify(aiChatClient, times(2)).complete(anyString(), anyString());
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient, times(2)).complete(anyString(), userPrompt.capture());
		assertThat(userPrompt.getAllValues().get(1)).contains("UNKNOWN_EVIDENCE WORK/a NCS-987654", "근거 id 만 1~3개");
		// 실패해도 다시 시도할 수 있게 직무 쌍 입력은 남는다
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ? AND validated = FALSE", Long.class,
				jobId)).isEqualTo(1L);
	}

	@Test
	void 첫_응답이_틀려도_다시_불러_맞으면_성공한다() throws Exception {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(good().replace("해요.", "한다."), 100),
				new AiCompletion(good(), 100));
		request(r1, r2, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));
		verify(aiChatClient, times(2)).complete(anyString(), anyString());
	}

	@Test
	void 정리한_작업은_입력이_남아_retry로_다시_성공한다() throws Exception {
		answer(unknownId());
		long jobId = id(request(r1, r2, "k1").andExpect(jsonPath("$.status").value("FAILED")));
		// 서버가 멈춘 채 남은 RUNNING 으로 돌려 놓고 정리한다
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", jobId);
		sqlSession.clearCache();

		assertThat(recovery.recover(aiJobMapper.findMaxJobId())).contains(jobId);

		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_JOB_INTERRUPTED"));
		answer(good());
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf)).andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.jobRoles[1].id").value(r2))
				.andExpect(jsonPath("$.result.items.length()").value(3));
	}

	@Test
	void 공고_요구가_사라진_뒤_retry하면_이유를_알려_FAILED() throws Exception { // 능력단위·기준선은 남아도 POSTING 칸을 쓸 수 없다
		answer(unknownId());
		long jobId = id(request(r1, r2, "k1").andExpect(jsonPath("$.status").value("FAILED")));
		jdbc.update("DELETE FROM posting_requirement WHERE posting_id IN (SELECT id FROM job_posting WHERE job_role_id = ?)", r1);
		sqlSession.clearCache();
		answer(good());
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf)).andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("JOB_COMPARE_EVIDENCE_EMPTY"))
				.andExpect(jsonPath("$.error.message").value("비교할 근거가 없는 직무가 있어요."));
	}

	@Test
	void 다른_사람은_내_비교_작업을_볼_수_없다() throws Exception {
		answer(good());
		long jobId = id(request(r1, r2, "k1"));
		long other = insertUser("other");
		jdbc.update("UPDATE ai_job SET owner_id = ? WHERE id = ?", other, jobId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_FOUND"));
	}

	@Test
	@WithAnonymousUser
	void 비회원은_요청할_수_없다() throws Exception {
		request(r1, r2, "k1").andExpect(status().isUnauthorized());
		verifyNoInteractions(aiChatClient);
	}

	// ---- 도우미 ----

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(content, 200));
	}

	/** r1(a)·r2(b) 의 올바른 응답. WORK 의 b 는 두 직무가 함께 가진 능력단위를 쓴다. */
	String good() {
		return """
				{"summary": "두 직무는 일하는 대상이 달라요.",
				 "items": [
				  {"aspect": "WORK", "a": {"text": "서버가 돌아가는 구조를 짜요.", "evidenceIds": ["NCS-%1$d"]},
				   "b": {"text": "모은 자료에서 뜻을 찾아내요.", "evidenceIds": ["NCS-%2$d"]}},
				  {"aspect": "COMPETENCY", "a": {"text": "자료를 담는 표를 설계하는 일을 해요.", "evidenceIds": ["BASE-%3$d"]},
				   "b": {"text": "표본의 성격을 읽는 기초를 익혀요.", "evidenceIds": ["BASE-%4$d"]}},
				  {"aspect": "POSTING", "a": {"text": "Spring 으로 서버를 만든 경험을 찾아요.", "evidenceIds": ["REQ-%5$d"]},
				   "b": {"text": "Python 으로 자료를 다룬 경험을 찾아요.", "evidenceIds": ["REQ-%6$d"]}}],
				 "uncertainties": []}"""
				.formatted(ncs1, ncsShared, base1, base2, req1, req2);
	}

	/** WORK 의 a 가 입력에 없는 id 를 인용한 응답. */
	String unknownId() {
		return good().replace("\"NCS-" + ncs1 + "\"", "\"NCS-987654\"");
	}

	ResultActions request(long first, long second, String key) throws Exception {
		return postJob("{\"feature\":\"JOB_COMPARE\",\"jobRoleIds\":[" + first + "," + second + "]}", key);
	}

	ResultActions postJob(String body, String key) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs").with(this::realCsrf).header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON).content(body));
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

	long insertUser(String loginId) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId, loginId,
				loginId);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long role(String name) {
		jdbc.update("INSERT INTO job_role (name, baseline_type) VALUES (?, 'NCS')", name + System.nanoTime());
		return jdbc.queryForObject("SELECT MAX(id) FROM job_role", Long.class);
	}

	long ncs(long roleId, String unitName, String definition) {
		jdbc.update("INSERT INTO ncs_unit (ncs_code, sub_class_name, unit_name, definition, version, base_date)"
				+ " VALUES (?, '분류', ?, ?, 'v1', CURRENT_DATE)", "NC" + System.nanoTime(), unitName, definition);
		long ncsId = jdbc.queryForObject("SELECT MAX(id) FROM ncs_unit", Long.class);
		jdbc.update("INSERT INTO competency (ncs_unit_id, display_name, dictionary_version) VALUES (?, '역량', 'v1')", ncsId);
		long compId = jdbc.queryForObject("SELECT MAX(id) FROM competency", Long.class);
		jdbc.update("INSERT INTO role_competency (job_role_id, competency_id) VALUES (?, ?)", roleId, compId);
		return ncsId;
	}

	long baseline(long roleId, String unitName, String element) {
		jdbc.update("INSERT INTO baseline_job_ability (job_role_id, occupation_name, unit_name, element_name,"
				+ " baseline_type, source, base_date) VALUES (?, '직업', ?, ?, 'NCS', '테스트', CURRENT_DATE)", roleId, unitName,
				element);
		return jdbc.queryForObject("SELECT MAX(id) FROM baseline_job_ability", Long.class);
	}

	long posting(long roleId) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', ?, 'ANY', '본문')", roleId);
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long skill(String name) {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES ((SELECT MIN(id) FROM competency), ?)", name);
		return jdbc.queryForObject("SELECT MAX(id) FROM skill", Long.class);
	}

	long requirement(long postingId, String type, String quote, long skillId) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type, quote,"
				+ " extracted_by, review_status) VALUES (?, (SELECT MIN(id) FROM competency), ?, ?, ?, 'AI', 'APPROVED')",
				postingId, skillId, type, quote);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

}
