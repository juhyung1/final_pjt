package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyInt;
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
 * S-35 자소서 초안·첨삭 (COVER_DRAFT cover-draft-v3, COVER_REVIEW cover-review-v2). 모델 호출은 가짜(AiChatClient mock)라
 * 실제 GMS 를 부르지 않는다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class CoverLetterApiTest {

	static final String Q1 = "{\"question\":\"지원 동기를 쓰세요\",\"limit\":200}";
	static final String R1 = "{\"question\":\"지원 동기를 쓰세요\",\"limit\":200,\"text\":\"저는 회원 API 를 만들었습니다. 장애를 99% 줄였습니다.\"}";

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
	long reqPreferred; // 역량 3, 우대, 승인 (경험 없는 역량)
	long reqPending; // 역량 4, 검수 전 (모델에 보내지 않는다)
	long e1;
	long otherExperience; // 남의 경험

	@BeforeEach
	void setUp() {
		tester = insertUser("tester", "홍길동");
		long other = insertUser("other", "김철수");
		e1 = insertExperience(tester, "2026-11-02", "회원 API 만들기 3개월");
		tag(e1, 1, 2);
		otherExperience = insertExperience(other, "2026-11-03", "남의 비공개 경험");
		tag(otherExperience, 3, 2);

		posting = insertPosting("EVAL_NONE_BODY_SECRET 본문 전체는 보내지 않는다");
		reqRequired = requirement(posting, 1, "REQUIRED", "APPROVED", "Spring Boot 로 API 를 개발해 본 분");
		reqPreferred = requirement(posting, 3, "PREFERRED", "EDITED", "Kafka 사용 경험");
		reqPending = requirement(posting, 4, "REQUIRED", "PENDING", "검수 전 문장");
	}

	@Test
	void 초안은_문단마다_근거를_주고_입력은_결과로_덮는다() throws Exception {
		answer(goodDraft());
		long jobId = id(draft(posting, "k1", Q1).andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));

		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.feature").value("COVER_DRAFT"))
				.andExpect(jsonPath("$.result.kind").value("DRAFT"))
				.andExpect(jsonPath("$.result.postingId").value(posting))
				.andExpect(jsonPath("$.result.promptVersion").value("cover-draft-v3"))
				.andExpect(jsonPath("$.result.answers[0].question").value("지원 동기를 쓰세요"))
				.andExpect(jsonPath("$.result.answers[0].limit").value(200))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].experiences[0].id").value(e1))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].experiences[0].name").value("회원 API 만들기 3개월"))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].requirements[0].id").value(reqRequired))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].grounded").value(true))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[1].grounded").value(false))
				.andExpect(jsonPath("$.result.input").doesNotExist());
		assertThat(jdbc.queryForObject("SELECT prompt_version FROM ai_job WHERE id = ?", String.class, jobId))
				.isEqualTo("cover-draft-v3");
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ? AND validated = TRUE",
				Long.class, jobId)).isEqualTo(1L);
	}

	@Test
	void 인용한_경험에_없는_공고_기술을_쓴_문단은_근거_없음과_unsupportedSkills로_표시하고_작업은_성공한다() throws Exception {
		long node = skillRequirement(posting, 1, "Node.js", "NodeJS");
		answer(skillDraft("백엔드 수업에서 Node.js와 MongoDB 를 활용해 회원 API 를 만들었습니다.", e1, node));
		long jobId = id(draft(posting, "k1", Q1).andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));

		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].experiences[0].id").value(e1))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].grounded").value(false))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].unsupportedSkills.length()").value(1))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].unsupportedSkills[0]").value("Node.js"))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[1].grounded").value(false))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[1].unsupportedSkills").doesNotExist());
		// 검증 실패·재시도가 아니라서 모델은 한 번만 부르고, 근거 없음으로 표시된 문단만 있어도 작업은 실패하지 않는다
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyInt());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id = ?", Integer.class, jobId))
				.isEqualTo(1);
	}

	@Test
	void 인용한_경험의_글이나_기술_별칭에_공고_기술이_있으면_근거_있음을_유지한다() throws Exception {
		long node = skillRequirement(posting, 1, "Node.js", "NodeJS");
		long withTech = insertExperience(tester, "2026-11-05", "NodeJS 로 REST API 서버 만들기");
		answer(skillDraft("백엔드 수업에서 Node.js와 REST API 를 만들었습니다.", withTech, node));
		long jobId = id(draft(posting, "k1", Q1).andExpect(jsonPath("$.status").value("SUCCEEDED")));

		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].grounded").value(true))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].unsupportedSkills").doesNotExist());
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyInt());
	}

	@Test
	void 모델에는_승인된_요구와_내_경험과_문항만_보내고_본문과_남의_기록과_이름은_보내지_않는다() throws Exception {
		answer(goodDraft());
		draft(posting, "k1", Q1);
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyInt());
		assertThat(userPrompt.getValue())
				.contains("REQ-" + reqRequired, "EXP-" + e1, "회원 API 만들기 3개월", "지원 동기를 쓰세요", "<data>")
				.doesNotContain("REQ-" + reqPending, "검수 전 문장", "EVAL_NONE_BODY_SECRET", "남의 비공개 경험", "홍길동",
						"tester", "Spring Boot 로 API 를 개발해 본 분");
	}

	@Test
	void 첨삭은_빠진_요구를_서버가_정하고_인용을_확인해_준다() throws Exception {
		answer(goodReview());
		long jobId = id(review(posting, "k1", R1).andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.feature").value("COVER_REVIEW"))
				.andExpect(jsonPath("$.result.kind").value("REVIEW"))
				.andExpect(jsonPath("$.result.promptVersion").value("cover-review-v4"))
				.andExpect(jsonPath("$.result.answers[0].checks[0].hint").isNotEmpty())
				.andExpect(jsonPath("$.result.missing.length()").value(2))
				.andExpect(jsonPath("$.result.missing[0].requirementId").value(reqRequired))
				.andExpect(jsonPath("$.result.missing[0].sentence").value("회원 API 경험으로 보여 주세요."))
				.andExpect(jsonPath("$.result.missing[0].hasExperience").value(true))
				.andExpect(jsonPath("$.result.missing[1].hasExperience").value(false))
				.andExpect(jsonPath("$.result.answers[0].text").value("저는 회원 API 를 만들었습니다. 장애를 99% 줄였습니다."))
				.andExpect(jsonPath("$.result.answers[0].claims[0].quote").value("장애를 99% 줄였습니다."))
				.andExpect(jsonPath("$.result.answers[0].claims[0].experiences[0].id").value(e1))
				.andExpect(jsonPath("$.result.answers[0].suggestions[0]").value("회원 API 를 설계하고 만들었습니다."));
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyString(), anyDouble(), anyInt());
		assertThat(userPrompt.getValue()).contains("저는 회원 API 를 만들었습니다.");
	}

	@Test
	void 첨삭은_구조_진단과_보완_질문을_주고_긴_경험은_뒷부분까지_모델에_보낸다() throws Exception {
		insertExperience(tester, "2026-11-20", "가".repeat(300) + " 캐시를 붙여 42초를 줄였다");
		answer(goodReview().replace("상황이 없습니다.", "42초를 줄인 상황이 없습니다."));
		long jobId = id(review(posting, "k1", R1).andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.result.answers[0].questionType").value("OTHER"))
				.andExpect(jsonPath("$.result.answers[0].checks.length()").value(5))
				.andExpect(jsonPath("$.result.answers[0].checks[1].status").value("MISSING"))
				.andExpect(jsonPath("$.result.answers[0].checks[1].label").value("상황과 역할"))
				.andExpect(jsonPath("$.result.answers[0].checks[1].question").value("어떤 문제가 있었나요?"));
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyString(), anyDouble(), anyInt());
		assertThat(userPrompt.getValue()).contains("캐시를 붙여 42초를 줄였다");
	}

	@Test
	void 다시_쓰기는_보완_답변을_모델에_보내고_답변의_수치까지_쓴_글을_준다() throws Exception {
		String question = R1.substring(0, R1.lastIndexOf('}'))
				+ ",\"answers\":[{\"key\":\"RESULT\",\"question\":\"무엇으로 확인했나요?\",\"answer\":\"응답 시간을 7초 줄였습니다\"}]}";
		answer("{\"answers\":[{\"no\":1,\"text\":\"회원 API 를 만들어 응답 시간을 7초 줄였습니다.\"}]}");
		long jobId = id(postJob(body("COVER_REWRITE", "[" + question + "]"), "w1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.feature").value("COVER_REWRITE"))
				.andExpect(jsonPath("$.result.kind").value("REWRITE"))
				.andExpect(jsonPath("$.result.postingId").value(posting))
				.andExpect(jsonPath("$.result.answers[0].text").value("회원 API 를 만들어 응답 시간을 7초 줄였습니다."));
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyString(), anyDouble(), anyInt());
		assertThat(userPrompt.getValue()).contains("응답 시간을 7초 줄였습니다", "결과와 근거").doesNotContain("남의 비공개 경험", "홍길동");
		// 같은 키로 답변만 바꾸면 다른 요청이다
		postJob(body("COVER_REWRITE", "[" + question.replace("7초", "8초") + "]"), "w1").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		post400(body("COVER_REWRITE", "[" + R1 + "]"), "COVER_ANSWERS_INVALID");
	}

	@Test
	void 진단이_없으면_한_번_다시_부르고_또_틀리면_FAILED이고_입력이_남아_다시_시도할_수_있다() throws Exception {
		answer(goodReview().replace("\"diagnosis\"", "\"none\""));
		long jobId = id(review(posting, "k1", R1).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT")));
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), anyString(), anyDouble(), anyInt());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ? AND validated = FALSE",
				Long.class, jobId)).isEqualTo(1L);

		answer(goodReview());
		mockMvc.perform(post("/api/ai-jobs/" + jobId + "/retry").with(this::realCsrf))
				.andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.answers[0].claims.length()").value(1));
	}

	@Test
	void 초안이_입력에_없는_근거_id나_지어낸_숫자나_글자_수_초과면_실패() throws Exception {
		answer(goodDraft().replace("EXP-" + e1, "EXP-987654"));
		draft(posting, "k1", Q1).andExpect(jsonPath("$.status").value("FAILED"));
		answer(goodDraft().replace("회원 API 를 만들며", "20년 동안 회원 API 를 만들며"));
		draft(posting, "k2", Q1).andExpect(jsonPath("$.status").value("FAILED"));
		answer(goodDraft().replace("회원 API 를 만들며", "가".repeat(230)));
		draft(posting, "k3", Q1).andExpect(jsonPath("$.status").value("FAILED"));
	}

	@Test
	void 문항과_글자_수_제한은_서버가_검사한다() throws Exception {
		String ok = "{\"question\":\"q\",\"limit\":200}";
		post400("{\"feature\":\"COVER_DRAFT\",\"postingId\":" + posting + "}", "COVER_QUESTIONS_INVALID");
		post400(body("COVER_DRAFT", "[]"), "COVER_QUESTIONS_INVALID");
		post400(body("COVER_DRAFT", "[" + ok + "," + ok + "," + ok + "," + ok + "]"), "COVER_QUESTIONS_INVALID");
		post400(body("COVER_DRAFT", "[{\"question\":\"  \",\"limit\":200}]"), "COVER_QUESTIONS_INVALID");
		post400(body("COVER_DRAFT", "[{\"question\":\"" + "가".repeat(201) + "\",\"limit\":200}]"),
				"COVER_QUESTIONS_INVALID");
		post400(body("COVER_DRAFT", "[{\"question\":\"q\",\"limit\":99}]"), "COVER_LIMIT_INVALID");
		post400(body("COVER_DRAFT", "[{\"question\":\"q\",\"limit\":2001}]"), "COVER_LIMIT_INVALID");
		post400(body("COVER_DRAFT", "[{\"question\":\"q\"}]"), "COVER_LIMIT_INVALID");
		post400(body("COVER_REVIEW", "[" + ok + "]"), "COVER_TEXT_INVALID");
		post400(body("COVER_REVIEW",
				"[{\"question\":\"q\",\"limit\":200,\"text\":\"" + "가".repeat(3001) + "\"}]"), "COVER_TEXT_INVALID");
		postJob("{\"feature\":\"COVER_DRAFT\",\"questions\":[" + ok + "]}", "kp").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("POSTING_REQUIRED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 평가용_공고는_막고_작업을_만들지_않는다() throws Exception {
		jdbc.update("UPDATE job_posting SET eval_split = 'EVAL' WHERE id = ?", posting);
		sqlSession.clearCache();
		answer(goodDraft());
		draft(posting, "k1", Q1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EVAL_POSTING_LOCKED"));
		review(posting, "k2", R1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EVAL_POSTING_LOCKED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE feature LIKE 'COVER_%'", Integer.class))
				.isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 승인된_요구가_없거나_없는_공고거나_초안인데_경험이_없으면_작업을_만들지_않는다() throws Exception {
		long empty = insertPosting("본문");
		requirement(empty, 1, "REQUIRED", "PENDING", "검수 전");
		draft(empty, "k1", Q1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("POSTING_REQUIREMENTS_EMPTY"));
		draft(999999, "k2", Q1).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));

		jdbc.update("DELETE FROM experience_competency WHERE experience_id = ?", e1);
		jdbc.update("DELETE FROM experience WHERE id = ?", e1);
		sqlSession.clearCache();
		draft(posting, "k3", Q1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("COVER_EXPERIENCE_EMPTY"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);

		// 첨삭은 경험이 없어도 받는다 (경험을 연결하지 못할 뿐이다)
		answer(goodReview().replace("\"experienceIds\": [\"EXP-" + e1 + "\"]", "\"experienceIds\": []"));
		review(posting, "k4", R1).andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void 같은_키와_같은_입력은_같은_작업을_주고_다른_입력이나_다른_공고나_다른_기능이면_409() throws Exception {
		answer(goodDraft());
		long first = id(draft(posting, "same", Q1));
		long second = id(draft(posting, "same", Q1));
		assertThat(second).isEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyInt());

		draft(posting, "same", Q1.replace("200", "300")).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		draft(posting, "same", Q1.replace("지원 동기", "성장 과정")).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		long another = insertPosting("다른 공고");
		requirement(another, 1, "REQUIRED", "APPROVED", "다른 요구");
		draft(another, "same", Q1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		review(posting, "same", R1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 실행_중인_작업에_같은_키로_다시_요청하면_같은_작업을_주고_새_작업도_모델_호출도_없다() throws Exception {
		answer(goodDraft());
		long first = id(draft(posting, "running", Q1));
		// 화면의 [결과 다시 보기]처럼 작업이 RUNNING 인 동안 같은 키로 다시 요청한다.
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", first);
		sqlSession.clearCache();
		int rows = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class);

		long again = id(draft(posting, "running", Q1).andExpect(jsonPath("$.status").value("RUNNING"))
				.andExpect(jsonPath("$.finishedAt").doesNotExist()));

		assertThat(again).isEqualTo(first);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isEqualTo(rows); // 새 작업도 하루 한도 소모도 없다
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyInt());
	}

	@Test
	void 새_키로_같은_입력을_다시_요청하면_이전_결과를_쓰지_않고_모델을_다시_불러_새_결과를_저장한다() throws Exception {
		String regenerated = goodDraft().replace("회원 API 를 만들며 서버 개발을 익혔습니다.", "회원 API 를 설계하며 서버 개발을 익혔습니다.");
		when(aiChatClient.complete(anyString(), anyString(), anyInt())).thenReturn(new AiCompletion(goodDraft(), 200),
				new AiCompletion(regenerated, 200));
		long first = id(draft(posting, "k1", Q1).andExpect(jsonPath("$.status").value("SUCCEEDED")));
		long second = id(draft(posting, "k2", Q1).andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].grounded").value(true)));
		assertThat(second).isNotEqualTo(first);
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), anyInt());
		mockMvc.perform(get("/api/ai-jobs/" + first))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].text").value("회원 API 를 만들며 서버 개발을 익혔습니다."));
		mockMvc.perform(get("/api/ai-jobs/" + second))
				.andExpect(jsonPath("$.result.answers[0].paragraphs[0].text").value("회원 API 를 설계하며 서버 개발을 익혔습니다."));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE feature = 'COVER_DRAFT'", Integer.class))
				.isEqualTo(2);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id = ?", Integer.class, second))
				.isEqualTo(1);
	}

	@Test
	void 새_키로_같은_입력의_첨삭을_다시_요청해도_모델을_다시_부른다() throws Exception {
		answer(goodDraft());
		draft(posting, "d1", Q1).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		answer(goodReview());
		review(posting, "r1", R1).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		review(posting, "r2", R1).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyInt()); // 초안
		// 첨삭은 자소서 전용 모델(app.ai.cover-model)로 부르고, 작업에도 실제로 부른 모델을 남긴다
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), eq("gpt-4.1"), eq(0.2), anyInt());
		assertThat(jdbc.queryForList("SELECT model FROM ai_job ORDER BY id", String.class))
				.containsExactly("gpt-4o-mini", "gpt-4.1", "gpt-4.1");
	}

	@Test
	void 고른_경험만_모델에_보내고_남의_경험_id는_조용히_빠진다() throws Exception {
		long e2 = insertExperience(tester, "2026-11-10", "고르지 않은 경험 기록");
		answer(goodDraft());
		long jobId = id(postJob(bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", "[" + e1 + "," + e1 + "," + otherExperience + "]"), "k1")
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED")));
		// 결과에 이 요청의 선택(정렬·중복 제거한 값)을 담아, 알림으로 다시 열 때 화면이 뺀 경험을 복원한다
		long low = Math.min(e1, otherExperience), high = Math.max(e1, otherExperience);
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.result.experienceIds.length()").value(2))
				.andExpect(jsonPath("$.result.experienceIds[0]").value(low))
				.andExpect(jsonPath("$.result.experienceIds[1]").value(high));
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyInt());
		assertThat(userPrompt.getValue()).contains("EXP-" + e1, "회원 API 만들기 3개월")
				.doesNotContain("EXP-" + e2, "고르지 않은 경험 기록", "EXP-" + otherExperience, "남의 비공개 경험");
	}

	@Test
	void experienceIds를_안_보내면_최근_경험을_모두_쓴다() throws Exception {
		long e2 = insertExperience(tester, "2026-11-10", "고르지 않은 경험 기록");
		answer(goodDraft());
		draft(posting, "k1", Q1).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyInt());
		assertThat(userPrompt.getValue()).contains("EXP-" + e1, "EXP-" + e2);
	}

	@Test
	void 고른_경험_목록이_잘못되면_400이고_작업을_만들지_않는다() throws Exception {
		String fiftyOne = java.util.stream.LongStream.rangeClosed(1, 51).mapToObj(String::valueOf)
				.collect(java.util.stream.Collectors.joining(","));
		for (String ids : new String[] { "[0]", "[-3]", "[" + e1 + ",null]", "[" + fiftyOne + "]" }) {
			post400(bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", ids), "COVER_EXPERIENCES_INVALID");
			post400(bodyWithExperiences("COVER_REVIEW", "[" + R1 + "]", ids), "COVER_EXPERIENCES_INVALID");
		}
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 고른_경험이_걸러서_0건이면_초안은_409이고_첨삭은_진행한다() throws Exception {
		for (String ids : new String[] { "[" + otherExperience + "]", "[999999]", "[]" }) {
			postJob(bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", ids), "d" + ids).andExpect(status().isConflict())
					.andExpect(jsonPath("$.code").value("COVER_EXPERIENCE_EMPTY"));
		}
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isZero();
		verifyNoInteractions(aiChatClient);

		answer(goodReview().replace("\"experienceIds\": [\"EXP-" + e1 + "\"]", "\"experienceIds\": []"));
		postJob(bodyWithExperiences("COVER_REVIEW", "[" + R1 + "]", "[" + otherExperience + "]"), "r1")
				.andExpect(jsonPath("$.status").value("SUCCEEDED"));
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture(), anyString(), anyDouble(), anyInt());
		assertThat(userPrompt.getValue()).doesNotContain("EXP-" + e1, "EXP-" + otherExperience);
	}

	@Test
	void 같은_키에_다른_경험_선택을_보내면_409이고_순서나_중복이_달라도_같은_선택이면_같은_작업() throws Exception {
		long e2 = insertExperience(tester, "2026-11-10", "두 번째 경험 기록");
		answer(goodDraft());
		long first = id(postJob(bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", "[" + e2 + "," + e1 + "]"), "same"));
		long again = id(postJob(bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", "[" + e1 + "," + e2 + "," + e1 + "]"),
				"same"));
		assertThat(again).isEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyInt());

		postJob(bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", "[" + e1 + "]"), "same").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		draft(posting, "same", Q1).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 첨삭은_고른_경험의_역량만_내_경험에_있는_역량으로_센다() throws Exception {
		long untagged = insertExperience(tester, "2026-11-10", "역량 태그 없는 경험");
		answer(goodReview().replace("\"experienceIds\": [\"EXP-" + e1 + "\"]", "\"experienceIds\": []"));
		long jobId = id(postJob(bodyWithExperiences("COVER_REVIEW", "[" + R1 + "]", "[" + untagged + "]"), "r1")
				.andExpect(jsonPath("$.status").value("SUCCEEDED")));
		// e1(역량 1)을 뺐으니 필수 요구(역량 1)도 내 경험에 없는 역량으로 본다
		mockMvc.perform(get("/api/ai-jobs/" + jobId))
				.andExpect(jsonPath("$.result.missing[0].requirementId").value(reqRequired))
				.andExpect(jsonPath("$.result.missing[0].hasExperience").value(false));
	}

	@Test
	void 모델_입력이_같아도_다시_만들면_이_요청의_경험_선택을_담고_같은_키_재요청은_같은_작업이다() throws Exception {
		answer(goodDraft());
		long first = id(draft(posting, "k1", Q1).andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(get("/api/ai-jobs/" + first)).andExpect(jsonPath("$.result.experienceIds").isEmpty());
		// 경험이 e1 하나뿐이라 직접 고른 [e1]도 모델 입력은 같지만, 새 키라서 모델을 다시 부른다
		String picked = bodyWithExperiences("COVER_DRAFT", "[" + Q1 + "]", "[" + e1 + "]");
		long second = id(postJob(picked, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED")));
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), anyInt());
		long again = id(postJob(picked, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED")));
		assertThat(again).isEqualTo(second);
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), anyInt());
		mockMvc.perform(get("/api/ai-jobs/" + second)).andExpect(jsonPath("$.result.experienceIds[0]").value(e1));
	}

	@Test
	void 하루_한도에_센다() throws Exception {
		for (int i = 0; i < 20; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key) VALUES (?, 'BRIEFING', 'FAILED', ?)",
					tester, "seed-" + i);
		}
		sqlSession.clearCache();
		draft(posting, "k1", Q1).andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
		review(posting, "k2", R1).andExpect(status().isTooManyRequests());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result", Integer.class)).isZero();
	}

	@Test
	void 다른_사람은_내_자소서_작업을_볼_수_없다() throws Exception {
		answer(goodDraft());
		long jobId = id(draft(posting, "k1", Q1));
		jdbc.update("UPDATE ai_job SET owner_id = (SELECT id FROM users WHERE login_id = 'other') WHERE id = ?", jobId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("AI_JOB_NOT_FOUND"));
	}

	@Test
	@WithAnonymousUser
	void 비회원은_요청할_수_없다() throws Exception {
		draft(posting, "k1", Q1).andExpect(status().isUnauthorized());
		review(posting, "k2", R1).andExpect(status().isUnauthorized());
		verifyNoInteractions(aiChatClient);
	}

	// ---- 도우미 ----

	String goodDraft() {
		return """
				{"answers": [{"no": 1, "paragraphs": [
				  {"text": "회원 API 를 만들며 서버 개발을 익혔습니다.", "experienceIds": ["EXP-%d"], "requirementIds": ["REQ-%d"]},
				  {"text": "성장하는 개발자가 되고 싶습니다.", "experienceIds": [], "requirementIds": []}]}]}"""
				.formatted(e1, reqRequired);
	}

	/** 문단 하나(경험 근거 있음)와 근거 없는 문단 하나. */
	String skillDraft(String text, long experienceId, long requirementId) {
		return """
				{"answers": [{"no": 1, "paragraphs": [
				  {"text": "%s", "experienceIds": ["EXP-%d"], "requirementIds": ["REQ-%d"]},
				  {"text": "성장하는 개발자가 되고 싶습니다.", "experienceIds": [], "requirementIds": []}]}]}"""
				.formatted(text, experienceId, requirementId);
	}

	String goodReview() {
		return """
				{"diagnosis": [{"no": 1, "questionType": "OTHER", "material": null, "checks": {
				   "ANSWER": {"status": "GOOD", "quote": "저는 회원 API 를 만들었습니다.", "comment": "바로 답했습니다.", "question": null},
				   "SITUATION": {"status": "MISSING", "quote": null, "comment": "상황이 없습니다.", "question": "어떤 문제가 있었나요?"},
				   "ACTION": {"status": "GOOD", "quote": null, "comment": "한 일이 있습니다.", "question": null},
				   "RESULT": {"status": "GOOD", "quote": null, "comment": "결과가 있습니다.", "question": null},
				   "LEARNING": {"status": "GOOD", "quote": null, "comment": "배운 점이 있습니다.", "question": null}}}],
				 "missingNotes": [{"requirementId": "REQ-%d", "text": "회원 API 경험으로 보여 주세요."}],
				 "unsupportedClaims": [{"no": 1, "quote": "장애를 99%% 줄였습니다.", "reason": "경험 기록에 성과가 없습니다.",
				   "experienceIds": ["EXP-%d"]}],
				 "suggestions": [{"no": 1, "quote": "저는 회원 API 를 만들었습니다.", "text": "회원 API 를 설계하고 만들었습니다."}]}""".formatted(reqRequired, e1);
	}

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(content, 200));
		when(aiChatClient.complete(anyString(), anyString(), anyInt())).thenReturn(new AiCompletion(content, 200));
		when(aiChatClient.complete(anyString(), anyString(), anyString(), anyDouble(), anyInt())).thenReturn(new AiCompletion(content, 200));
	}

	ResultActions draft(long postingId, String key, String question) throws Exception {
		return postJob(body("COVER_DRAFT", postingId, "[" + question + "]"), key);
	}

	ResultActions review(long postingId, String key, String question) throws Exception {
		return postJob(body("COVER_REVIEW", postingId, "[" + question + "]"), key);
	}

	String body(String feature, String questions) {
		return body(feature, posting, questions);
	}

	String body(String feature, long postingId, String questions) {
		return "{\"feature\":\"" + feature + "\",\"postingId\":" + postingId + ",\"questions\":" + questions + "}";
	}

	String bodyWithExperiences(String feature, String questions, String experienceIds) {
		return "{\"feature\":\"" + feature + "\",\"postingId\":" + posting + ",\"questions\":" + questions
				+ ",\"experienceIds\":" + experienceIds + "}";
	}

	void post400(String body, String code) throws Exception {
		postJob(body, "bad-" + System.nanoTime()).andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value(code));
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

	/** 기술(skill)이 있는 승인된 필수 요구. 기술 별칭을 하나 둔다. */
	long skillRequirement(long postingId, long competencyId, String skillName, String alias) {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (?, ?)", competencyId, skillName);
		long skillId = jdbc.queryForObject("SELECT id FROM skill WHERE name = ?", Long.class, skillName);
		jdbc.update("INSERT INTO skill_alias (skill_id, alias) VALUES (?, ?)", skillId, alias);
		jdbc.update("INSERT INTO posting_requirement (posting_id, skill_id, competency_id, requirement_type, quote,"
				+ " extracted_by, review_status) VALUES (?, ?, ?, 'REQUIRED', ?, 'AI', 'APPROVED')", postingId, skillId,
				competencyId, skillName + " 사용 경험");
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

	long requirement(long postingId, long competencyId, String type, String reviewStatus, String quote) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, ?, ?, ?, 'AI', ?)", postingId, competencyId, type, quote, reviewStatus);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

}
