package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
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
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;

import tools.jackson.databind.ObjectMapper;

/**
 * S-20 AI 공고 도우미 (POSTING_HELPER, posting-helper-v1). 모델 호출은 가짜(AiChatClient mock)라 실제 GMS 를 부르지 않는다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class PostingHelperApiTest {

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

	long tester;
	long posting;
	long reqRequired; // 역량 1, 필수, 승인 (내 경험이 있는 역량)
	long reqPreferred; // 역량 3, 우대, 승인 (공백 역량)
	long reqPending; // 역량 4, 검수 전 (모델에 보내지 않는다)
	long e1;

	@BeforeEach
	void setUp() {
		tester = insertUser("tester", "홍길동");
		long other = insertUser("other", "김철수");
		e1 = insertExperience(tester, "2026-11-02", "회원 API 만들기");
		tag(e1, 1, 2);
		long otherExperience = insertExperience(other, "2026-11-03", "남의 비공개 경험");
		tag(otherExperience, 3, 2);

		posting = insertPosting("EVAL_NONE_BODY_SECRET 본문 전체는 보내지 않는다");
		reqRequired = requirement(posting, 1, "REQUIRED", "APPROVED", "Spring Boot 로 API 를 개발해 본 분");
		reqPreferred = requirement(posting, 3, "PREFERRED", "EDITED", "Kafka 사용 경험");
		reqPending = requirement(posting, 4, "REQUIRED", "PENDING", "검수 전 문장");
	}

	@Test
	void 도우미는_질문과_요약을_근거와_함께_주고_공백_역량은_서버가_정한다() throws Exception {
		answer(good());
		long jobId = id(request(posting, "k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));

		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.feature").value("POSTING_HELPER"))
				.andExpect(jsonPath("$.result.postingId").value(posting))
				.andExpect(jsonPath("$.result.promptVersion").value("posting-helper-v1"))
				.andExpect(jsonPath("$.result.summary").value("백엔드 API 개발자를 찾는 공고입니다."))
				.andExpect(jsonPath("$.result.questions[0].requirements[0].id").value(reqRequired))
				.andExpect(jsonPath("$.result.questions[0].experiences[0].id").value(e1))
				.andExpect(jsonPath("$.result.questions[0].experiences[0].name").value("회원 API 만들기"))
				.andExpect(jsonPath("$.result.questions[0].answerHint").value("회원 API 경험으로 답합니다."))
				.andExpect(jsonPath("$.result.gaps.length()").value(1))
				.andExpect(jsonPath("$.result.gaps[0].competencyId").value(3))
				.andExpect(jsonPath("$.result.gaps[0].requirementType").value("PREFERRED"))
				.andExpect(jsonPath("$.result.gaps[0].sentence").value("메시지 큐를 직접 써 보면 좋습니다."))
				.andExpect(jsonPath("$.result.hasExperience").value(true));
		assertThat(jdbc.queryForObject("SELECT prompt_version FROM ai_job WHERE id = ?", String.class, jobId))
				.isEqualTo("posting-helper-v1");
		// 도우미만 전용 모델(app.ai.helper-model)로 부르고, 작업에도 실제로 부른 모델을 남긴다.
		assertThat(jdbc.queryForObject("SELECT model FROM ai_job WHERE id = ?", String.class, jobId)).isEqualTo("gpt-4o");
	}

	@Test
	void 모델에는_승인된_요구와_내_경험만_보내고_본문과_남의_기록과_이름은_보내지_않는다() throws Exception {
		answer(good());
		request(posting, "k1");
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), eq("gpt-4o"), eq(0.2));
		assertThat(userPrompt.getValue())
				.contains("REQ-" + reqRequired, "REQ-" + reqPreferred, "EXP-" + e1, "회원 API 만들기",
						"Spring Boot 로 API 를 개발해 본 분", "<data>")
				.doesNotContain("REQ-" + reqPending, "검수 전 문장", "EVAL_NONE_BODY_SECRET", "남의 비공개 경험", "홍길동",
						"tester");
	}

	@Test
	void 입력에_없는_근거_id를_쓰면_한_번_다시_부르고_또_틀리면_FAILED() throws Exception {
		answer("""
				{"summary": "요약", "questions": [{"question": "질문", "requirementIds": ["REQ-987654"],
				 "experienceIds": [], "answerHint": ""}], "gapNotes": []}""");
		long jobId = id(request(posting, "k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT")));
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), eq("gpt-4o"), eq(0.2));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ?", Long.class, jobId))
				.isZero();
	}

	@Test
	void 남의_경험_id와_서버가_정하지_않은_공백_역량도_거부한다() throws Exception {
		long otherExperience = jdbc.queryForObject("SELECT id FROM experience WHERE task = '남의 비공개 경험'", Long.class);
		answer("""
				{"summary": "요약", "questions": [{"question": "질문", "requirementIds": ["REQ-%d"],
				 "experienceIds": ["EXP-%d"], "answerHint": "힌트"}], "gapNotes": []}""".formatted(reqRequired,
				otherExperience));
		request(posting, "k1").andExpect(jsonPath("$.status").value("FAILED"));

		answer("""
				{"summary": "요약", "questions": [{"question": "질문", "requirementIds": ["REQ-%d"],
				 "experienceIds": [], "answerHint": ""}], "gapNotes": [{"competencyId": 1, "text": "이미 근거가 있는 역량"}]}"""
				.formatted(reqRequired));
		request(posting, "k2").andExpect(jsonPath("$.status").value("FAILED"));
	}

	@Test
	void 경험이_없으면_답변_힌트를_빼고_질문만_보여_준다() throws Exception {
		jdbc.update("DELETE FROM experience_competency WHERE experience_id = ?", e1);
		jdbc.update("DELETE FROM experience WHERE id = ?", e1);
		sqlSession.clearCache();
		answer("""
				{"summary": "요약", "questions": [{"question": "질문", "requirementIds": ["REQ-%d"],
				 "experienceIds": [], "answerHint": "경험이 없는데 지어낸 힌트"}],
				 "gapNotes": [{"competencyId": 1, "text": "x"}]}""".formatted(reqRequired));
		// 경험을 지웠으니 역량 1도 공백이다. 서버가 정한 공백(1, 3)에 있어서 통과한다.
		long jobId = id(request(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.result.hasExperience").value(false))
				.andExpect(jsonPath("$.result.questions[0].experiences.length()").value(0))
				.andExpect(jsonPath("$.result.questions[0].answerHint").doesNotExist())
				.andExpect(jsonPath("$.result.gaps.length()").value(2))
				.andExpect(jsonPath("$.result.gaps[0].competencyId").value(1));
	}

	@Test
	void 평가용_공고는_막고_작업을_만들지_않는다() throws Exception {
		jdbc.update("UPDATE job_posting SET eval_split = 'EVAL' WHERE id = ?", posting);
		sqlSession.clearCache();
		answer(good());
		request(posting, "k1").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EVAL_POSTING_LOCKED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE feature = 'POSTING_HELPER'", Integer.class))
				.isZero();
		verifyNoInteractions(aiChatClient);

		// 조정용·구분 없음 공고는 쓸 수 있다
		jdbc.update("UPDATE job_posting SET eval_split = 'TUNE' WHERE id = ?", posting);
		sqlSession.clearCache();
		request(posting, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void 승인된_요구_역량이_없거나_없는_공고거나_공고를_빼면_작업을_만들지_않는다() throws Exception {
		long empty = insertPosting("본문");
		requirement(empty, 1, "REQUIRED", "PENDING", "검수 전");
		request(empty, "k1").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("POSTING_REQUIREMENTS_EMPTY"));
		request(999999, "k2").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
		postJob("{\"feature\":\"POSTING_HELPER\"}", "k3").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("POSTING_REQUIRED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 같은_키는_같은_작업을_주고_다른_공고에_쓰면_409() throws Exception {
		answer(good());
		long first = id(request(posting, "same"));
		long second = id(request(posting, "same"));
		assertThat(second).isEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), eq("gpt-4o"), eq(0.2));

		long another = insertPosting("다른 공고");
		requirement(another, 1, "REQUIRED", "APPROVED", "다른 요구");
		request(another, "same").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 실행_중인_작업에_같은_키로_다시_요청하면_같은_작업을_주고_새_작업도_모델_호출도_없다() throws Exception {
		answer(good());
		long first = id(request(posting, "running"));
		// 화면의 [결과 다시 보기]처럼 작업이 RUNNING 인 동안 같은 키로 다시 요청한다.
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", first);
		sqlSession.clearCache();
		int rows = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class);

		long again = id(request(posting, "running").andExpect(jsonPath("$.status").value("RUNNING"))
				.andExpect(jsonPath("$.finishedAt").doesNotExist()));

		assertThat(again).isEqualTo(first);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isEqualTo(rows); // 새 작업도 하루 한도 소모도 없다
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), eq("gpt-4o"), eq(0.2));
	}

	@Test
	void 새_키로_같은_입력을_다시_요청하면_이전_결과를_쓰지_않고_모델을_다시_불러_새_결과를_저장한다() throws Exception {
		String regenerated = good().replace("백엔드 API 개발자를 찾는 공고입니다.", "API 를 만드는 백엔드 개발자를 찾습니다.");
		when(aiChatClient.complete(anyString(), anyString(), eq("gpt-4o"), eq(0.2))).thenReturn(new AiCompletion(good(), 200),
				new AiCompletion(regenerated, 200));
		long first = id(request(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED")));
		long second = id(request(posting, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED")));
		assertThat(second).isNotEqualTo(first);
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), eq("gpt-4o"), eq(0.2));
		mockMvc.perform(get("/api/ai-jobs/" + first))
				.andExpect(jsonPath("$.result.summary").value("백엔드 API 개발자를 찾는 공고입니다."));
		mockMvc.perform(get("/api/ai-jobs/" + second))
				.andExpect(jsonPath("$.result.summary").value("API 를 만드는 백엔드 개발자를 찾습니다."));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id = ?", Integer.class, second))
				.isEqualTo(1);
	}

	@Test
	void 하루_한도에_센다() throws Exception {
		for (int i = 0; i < 20; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key) VALUES (?, 'BRIEFING', 'FAILED', ?)",
					tester, "seed-" + i);
		}
		sqlSession.clearCache();
		request(posting, "k1").andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	@Test
	void 다른_사람은_내_도우미_작업을_볼_수_없다() throws Exception {
		answer(good());
		long jobId = id(request(posting, "k1"));
		jdbc.update("UPDATE ai_job SET owner_id = (SELECT id FROM users WHERE login_id = 'other') WHERE id = ?", jobId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_FOUND"));
	}

	@Test
	@WithAnonymousUser
	void 비회원은_요청할_수_없다() throws Exception {
		request(posting, "k1").andExpect(status().isUnauthorized());
		verifyNoInteractions(aiChatClient);
	}

	// ---- 도우미 ----

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString(), eq("gpt-4o"), eq(0.2))).thenReturn(new AiCompletion(content, 200));
	}

	String good() {
		return """
				{"summary": "백엔드 API 개발자를 찾는 공고입니다.",
				 "questions": [{"question": "API 를 설계해 본 경험을 말씀해 주세요.", "requirementIds": ["REQ-%d"],
				   "experienceIds": ["EXP-%d"], "answerHint": "회원 API 경험으로 답합니다."},
				  {"question": "메시지 큐를 써 본 적이 있나요?", "requirementIds": ["REQ-%d"], "experienceIds": [],
				   "answerHint": ""},
				  {"question": "요구에 닿지 않는 질문", "requirementIds": [], "experienceIds": [], "answerHint": ""}],
				 "gapNotes": [{"competencyId": 3, "text": "메시지 큐를 직접 써 보면 좋습니다."}]}"""
				.formatted(reqRequired, e1, reqPreferred);
	}

	ResultActions request(long postingId, String key) throws Exception {
		return postJob("{\"feature\":\"POSTING_HELPER\",\"postingId\":" + postingId + "}", key);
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

	long insertPosting(String body) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', 1, 'ANY', ?)", body);
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long requirement(long postingId, long competencyId, String type, String reviewStatus, String quote) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, ?, ?, ?, 'AI', ?)", postingId, competencyId, type, quote, reviewStatus);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

}
