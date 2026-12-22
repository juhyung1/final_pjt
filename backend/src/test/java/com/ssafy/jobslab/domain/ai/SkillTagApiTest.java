package com.ssafy.jobslab.domain.ai;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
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
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.service.AiJobRunner;
import com.ssafy.jobslab.global.client.ai.AiChatClient;
import com.ssafy.jobslab.global.client.ai.AiChatClient.AiCompletion;

import tools.jackson.databind.ObjectMapper;

/**
 * B1 경험→역량 추천 (SKILL_TAG, skill-tag-v1)과 경험 쪽 조회·수락·거절 API. 모델 호출은 가짜(AiChatClient mock)다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class SkillTagApiTest {

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	ObjectMapper objectMapper;

	@Autowired
	AiJobRunner runner;

	@Autowired
	com.ssafy.jobslab.domain.experience.ExperienceService experienceService;

	@MockitoBean
	AiChatClient aiChatClient;

	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	long tester;
	long other;
	long exp;
	long otherExp;

	@BeforeEach
	void setUp() {
		tester = insertUser("tester", "홍길동", "길동이");
		other = insertUser("other", "김철수", "철수");
		exp = insertExperience(tester, "스프링으로 회원 API 를 직접 만들고 배포했다.", "https://example.com/SECRET_OUTPUT_LINK");
		otherExp = insertExperience(other, "남의 비공개 경험", null);
	}

	// ---- 요청·저장 ----

	@Test
	void 추천을_요청하면_SUCCEEDED가_되고_추천이_PENDING으로_저장된다() throws Exception {
		answer(good());
		long jobId = id(request(exp, "k1").andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.feature").value("SKILL_TAG")));

		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isOk())
				.andExpect(jsonPath("$.result.promptVersion").value("skill-tag-v1"))
				.andExpect(jsonPath("$.result.suggestions.length()").value(2))
				.andExpect(jsonPath("$.result.suggestions[0].competencyId").value(1))
				.andExpect(jsonPath("$.result.suggestions[0].level").value(2));
		Map<String, Object> job = jdbc.queryForMap("SELECT experience_id, prompt_version FROM ai_job WHERE id = ?", jobId);
		assertThat(((Number) job.get("experience_id")).longValue()).isEqualTo(exp);
		assertThat(job.get("prompt_version")).isEqualTo("skill-tag-v1");

		List<Map<String, Object>> rows = jdbc.queryForList(
				"SELECT competency_id, experience_revision, suggestion_rank, suggested_level, reason, decision, decided_at"
						+ " FROM skill_tag_suggestion WHERE experience_id = ? AND ai_job_id = ? ORDER BY suggestion_rank",
				exp, jobId);
		assertThat(rows).hasSize(2);
		assertThat(rows.get(0).get("competency_id")).isEqualTo(1L);
		assertThat(rows.get(0).get("suggestion_rank")).isEqualTo(1);
		assertThat(rows.get(0).get("suggested_level")).isEqualTo(2);
		assertThat(rows.get(0).get("experience_revision")).isEqualTo(1);
		assertThat(rows.get(0).get("decision")).isEqualTo("PENDING");
		assertThat(rows.get(0).get("decided_at")).isNull();
		assertThat(rows.get(1).get("competency_id")).isEqualTo(3L);
		assertThat(rows.get(1).get("suggestion_rank")).isEqualTo(2);
		// 추천은 사람이 수락하기 전에는 경험 역량 태그가 아니다
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Long.class, exp))
				.isZero();
	}

	@Test
	void 후보에_없는_역량_중복_허용되지_않는_level_4번째부터는_버린다() throws Exception {
		answer("""
				{"suggestions": [
				 {"competencyId": 987654, "level": 2, "reason": "지어낸 역량"},
				 {"competencyId": 1, "level": 3, "reason": "level 이 허용되지 않음"},
				 {"competencyId": 1, "level": 2, "reason": "  처음 쓴 것만 남김  "},
				 {"competencyId": 1, "level": 1, "reason": "중복"},
				 {"competencyId": 2, "level": 1, "reason": "둘째"},
				 {"competencyId": 3, "level": 2, "reason": "%s"},
				 {"competencyId": 4, "level": 1, "reason": "넷째는 버린다"}]}""".formatted("가".repeat(250)));
		long jobId = id(request(exp, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED")));

		List<Map<String, Object>> rows = jdbc.queryForList(
				"SELECT competency_id, suggested_level, reason FROM skill_tag_suggestion WHERE ai_job_id = ? ORDER BY suggestion_rank",
				jobId);
		assertThat(rows).extracting(r -> r.get("competency_id")).containsExactly(1L, 2L, 3L);
		assertThat(rows.get(0).get("suggested_level")).isEqualTo(2);
		assertThat(rows.get(0).get("reason")).isEqualTo("처음 쓴 것만 남김");
		assertThat((String) rows.get(2).get("reason")).hasSize(200);
	}

	@Test
	void 쓸_수_있는_추천이_하나도_없으면_한_번_다시_부르고_또_틀리면_FAILED() throws Exception {
		answer("""
				{"suggestions": [{"competencyId": 987654, "level": 2, "reason": "지어낸 역량"}]}""");
		long jobId = id(request(exp, "k1").andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT")));
		verify(aiChatClient, times(2)).complete(anyString(), anyString());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill_tag_suggestion WHERE ai_job_id = ?", Long.class, jobId))
				.isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ?", Long.class, jobId)).isZero();
	}

	@Test
	void 모델에는_경험_종류와_내용과_역량_후보만_보내고_링크와_이름은_보내지_않는다() throws Exception {
		answer(good());
		request(exp, "k1");
		ArgumentCaptor<String> userPrompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), userPrompt.capture());
		assertThat(userPrompt.getValue())
				.contains("스프링으로 회원 API 를 직접 만들고 배포했다.", "PROJECT", "\"competencies\"", "<data>")
				.doesNotContain("SECRET_OUTPUT_LINK", "example.com", "홍길동", "길동이", "tester", "남의 비공개 경험", "2026");
	}

	@Test
	void 같은_경험_내용이면_캐시를_쓰고_새_작업에도_추천이_저장된다() throws Exception {
		answer(good());
		long first = id(request(exp, "k1"));
		long second = id(request(exp, "k2"));
		assertThat(second).isNotEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill_tag_suggestion WHERE ai_job_id = ?", Long.class, second))
				.isEqualTo(2);
		// 조회는 가장 최근 작업의 추천만 준다
		mockMvc.perform(get("/api/experiences/" + exp + "/skill-tags")).andExpect(status().isOk())
				.andExpect(jsonPath("$.jobId").value(second)).andExpect(jsonPath("$.items.length()").value(2));
	}

	@Test
	void experienceId가_없으면_400() throws Exception {
		postJob("{\"feature\":\"SKILL_TAG\"}", "k1").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("EXPERIENCE_REQUIRED"));
		verifyNoInteractions(aiChatClient);
	}

	// ---- 조회 ----

	@Test
	void 추천을_받기_전에는_jobId가_null이고_items가_비어_있다() throws Exception {
		mockMvc.perform(get("/api/experiences/" + exp + "/skill-tags")).andExpect(status().isOk())
				.andExpect(jsonPath("$.experienceRevision").value(1)).andExpect(jsonPath("$.jobId").isEmpty())
				.andExpect(jsonPath("$.stale").value(false)).andExpect(jsonPath("$.items.length()").value(0));
	}

	@Test
	void 조회는_순서대로_이름과_상태를_준다() throws Exception {
		answer(good());
		long jobId = id(request(exp, "k1"));
		mockMvc.perform(get("/api/experiences/" + exp + "/skill-tags")).andExpect(status().isOk())
				.andExpect(jsonPath("$.experienceRevision").value(1)).andExpect(jsonPath("$.jobId").value(jobId))
				.andExpect(jsonPath("$.stale").value(false))
				.andExpect(jsonPath("$.items[0].competencyId").value(1))
				.andExpect(jsonPath("$.items[0].competencyName").value(
						jdbc.queryForObject("SELECT display_name FROM competency WHERE id = 1", String.class)))
				.andExpect(jsonPath("$.items[0].suggestedLevel").value(2))
				.andExpect(jsonPath("$.items[0].reason").value("직접 API 를 만들고 배포했습니다."))
				.andExpect(jsonPath("$.items[0].rank").value(1)).andExpect(jsonPath("$.items[0].decision").value("PENDING"))
				.andExpect(jsonPath("$.items[0].decidedAt").isEmpty())
				.andExpect(jsonPath("$.items[1].rank").value(2));
	}

	// ---- 수락·거절 ----

	@Test
	void 수락하면_지정한_level로_역량_태그가_붙고_경험_revision은_그대로다() throws Exception {
		answer(good());
		request(exp, "k1");
		long first = suggestion(exp, 1);
		decide(exp, first, "{\"decision\":\"ACCEPTED\",\"level\":1}").andExpect(status().isOk())
				.andExpect(jsonPath("$.id").value(first)).andExpect(jsonPath("$.decision").value("ACCEPTED"))
				.andExpect(jsonPath("$.decidedAt").isNotEmpty()).andExpect(jsonPath("$.suggestedLevel").value(2));
		assertThat(tagLevel(exp, 1)).isEqualTo(1);
		assertThat(jdbc.queryForObject("SELECT revision FROM experience WHERE id = ?", Integer.class, exp)).isEqualTo(1);
		// 남은 추천은 낡은 것이 되지 않는다
		mockMvc.perform(get("/api/experiences/" + exp + "/skill-tags")).andExpect(jsonPath("$.stale").value(false));
	}

	@Test
	void level을_생략하면_추천_level로_붙는다() throws Exception {
		answer(good());
		request(exp, "k1");
		decide(exp, suggestion(exp, 1), "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk());
		assertThat(tagLevel(exp, 1)).isEqualTo(2);
	}

	@Test
	void 이미_같은_역량_태그가_있으면_level만_바꾼다() throws Exception {
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 1)", exp);
		answer(good());
		request(exp, "k1");
		decide(exp, suggestion(exp, 1), "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk());
		assertThat(tagLevel(exp, 1)).isEqualTo(2);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Long.class, exp))
				.isEqualTo(1);
	}

	@Test
	void 거절하면_기록만_남고_역량_태그는_붙지_않는다() throws Exception {
		answer(good());
		request(exp, "k1");
		long first = suggestion(exp, 1);
		decide(exp, first, "{\"decision\":\"REJECTED\"}").andExpect(status().isOk())
				.andExpect(jsonPath("$.decision").value("REJECTED")).andExpect(jsonPath("$.decidedAt").isNotEmpty());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Long.class, exp))
				.isZero();
	}

	@Test
	void 수락하면_경험_날짜를_포함하는_CURRENT_분석만_STALE이_되고_revision은_그대로다() throws Exception {
		long inRange = insertSnapshot(tester, "2026-10-01", "2026-11-30", "CURRENT"); // 경험 done_date 2026-11-02 포함
		long outOfRange = insertSnapshot(tester, "2026-12-01", "2026-12-31", "CURRENT");
		long otherUsers = insertSnapshot(other, "2026-10-01", "2026-11-30", "CURRENT");
		answer(good());
		request(exp, "k1");
		decide(exp, suggestion(exp, 1), "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk());
		assertThat(snapshotStatus(inRange)).isEqualTo("STALE");
		assertThat(snapshotStatus(outOfRange)).isEqualTo("CURRENT");
		assertThat(snapshotStatus(otherUsers)).isEqualTo("CURRENT");
		assertThat(jdbc.queryForObject("SELECT revision FROM experience WHERE id = ?", Integer.class, exp)).isEqualTo(1);
	}

	@Test
	void 거절하면_분석은_그대로_CURRENT다() throws Exception {
		long snapshot = insertSnapshot(tester, "2026-10-01", "2026-11-30", "CURRENT");
		answer(good());
		request(exp, "k1");
		decide(exp, suggestion(exp, 1), "{\"decision\":\"REJECTED\"}").andExpect(status().isOk());
		assertThat(snapshotStatus(snapshot)).isEqualTo("CURRENT");
	}

	@Test
	void 하나를_수락해_분석이_STALE이_된_뒤에도_남은_추천은_수락할_수_있다() throws Exception {
		long snapshot = insertSnapshot(tester, "2026-10-01", "2026-11-30", "CURRENT");
		answer(good());
		request(exp, "k1");
		decide(exp, suggestion(exp, 1), "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk());
		assertThat(snapshotStatus(snapshot)).isEqualTo("STALE");
		// revision 을 올렸다면 여기서 SUGGESTION_STALE(409) 이 났을 것이다
		decide(exp, suggestion(exp, 2), "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk())
				.andExpect(jsonPath("$.decision").value("ACCEPTED"));
		assertThat(tagLevel(exp, 3)).isEqualTo(1);
	}

	@Test
	void 채택률_집계_쿼리는_결정한_추천_중_수락_비율을_준다() throws Exception {
		answer(good());
		request(exp, "k1");
		decide(exp, suggestion(exp, 1), "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk());
		decide(exp, suggestion(exp, 2), "{\"decision\":\"REJECTED\"}").andExpect(status().isOk());
		// B7 평가용: 프롬프트 버전별 채택률. PENDING 은 분모에서 뺀다 (docs/inji0212/changes/2026-12-07-WD-01-역량-추천.md)
		Double rate = jdbc.queryForObject("SELECT 1.0 * SUM(CASE WHEN s.decision = 'ACCEPTED' THEN 1 ELSE 0 END)"
				+ " / NULLIF(SUM(CASE WHEN s.decision <> 'PENDING' THEN 1 ELSE 0 END), 0)"
				+ " FROM skill_tag_suggestion s JOIN ai_job j ON j.id = s.ai_job_id WHERE j.prompt_version = 'skill-tag-v1'",
				Double.class);
		assertThat(rate).isEqualTo(0.5); // 1.0 * 은 H2 의 정수 나눗셈(1/2=0)을 피한다. MySQL 은 / 가 소수 나눗셈이라 어느 쪽이든 같다
	}

	@Test
	void 이미_결정한_추천은_409() throws Exception {
		answer(good());
		request(exp, "k1");
		long first = suggestion(exp, 1);
		decide(exp, first, "{\"decision\":\"REJECTED\"}").andExpect(status().isOk());
		decide(exp, first, "{\"decision\":\"ACCEPTED\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("SUGGESTION_ALREADY_DECIDED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Long.class, exp))
				.isZero();
	}

	@Test
	void 추천을_받은_뒤_경험이_고쳐지면_stale이고_수락은_409() throws Exception {
		answer(good());
		request(exp, "k1");
		long first = suggestion(exp, 1);
		jdbc.update("UPDATE experience SET revision = revision + 1 WHERE id = ?", exp);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/experiences/" + exp + "/skill-tags")).andExpect(status().isOk())
				.andExpect(jsonPath("$.experienceRevision").value(2)).andExpect(jsonPath("$.stale").value(true))
				.andExpect(jsonPath("$.items.length()").value(2));
		decide(exp, first, "{\"decision\":\"ACCEPTED\"}").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("SUGGESTION_STALE"));
		assertThat(jdbc.queryForObject("SELECT decision FROM skill_tag_suggestion WHERE id = ?", String.class, first))
				.isEqualTo("PENDING");
	}

	@Test
	void decision이나_level이_틀리면_400() throws Exception {
		answer(good());
		request(exp, "k1");
		long first = suggestion(exp, 1);
		decide(exp, first, "{\"decision\":\"MAYBE\"}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_DECISION"));
		decide(exp, first, "{}").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DECISION"));
		decide(exp, first, "{\"decision\":\"ACCEPTED\",\"level\":3}").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("INVALID_LEVEL"));
		assertThat(jdbc.queryForObject("SELECT decision FROM skill_tag_suggestion WHERE id = ?", String.class, first))
				.isEqualTo("PENDING");
	}

	// ---- 권한 ----

	@Test
	void 남의_경험으로는_추천_요청_조회_수락_모두_404() throws Exception {
		request(otherExp, "k1").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
		verifyNoInteractions(aiChatClient);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Long.class)).isZero();

		long otherJob = insertSkillTagJob(other, otherExp, "other-job");
		long foreign = insertSuggestion(otherExp, otherJob, 1, 1);
		mockMvc.perform(get("/api/experiences/" + otherExp + "/skill-tags")).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
		decide(otherExp, foreign, "{\"decision\":\"ACCEPTED\"}").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("EXPERIENCE_NOT_FOUND"));
		assertThat(jdbc.queryForObject("SELECT decision FROM skill_tag_suggestion WHERE id = ?", String.class, foreign))
				.isEqualTo("PENDING");
	}

	@Test
	void 내_경험_주소로_다른_경험의_추천을_수락할_수_없다() throws Exception {
		long otherJob = insertSkillTagJob(other, otherExp, "other-job");
		long foreign = insertSuggestion(otherExp, otherJob, 1, 1);
		decide(exp, foreign, "{\"decision\":\"ACCEPTED\"}").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("SKILL_TAG_SUGGESTION_NOT_FOUND"));
		decide(exp, 987654, "{\"decision\":\"ACCEPTED\"}").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("SKILL_TAG_SUGGESTION_NOT_FOUND"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Long.class,
				otherExp)).isZero();
	}

	@Test
	@WithAnonymousUser
	void 비회원은_요청도_조회도_수락도_할_수_없다() throws Exception {
		request(exp, "k1").andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/experiences/" + exp + "/skill-tags")).andExpect(status().isUnauthorized());
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 지워진_경험을_가리키는_작업은_EXPERIENCE_NOT_FOUND로_FAILED() throws Exception {
		// 경험 FK 가 없어서 이런 작업 행이 남을 수 있다. 실행기는 FK 오류 없이 FAILED 로 끝낸다.
		long jobId = insertSkillTagJob(tester, 987654, "ghost");
		jdbc.update("UPDATE ai_job SET status = 'PENDING' WHERE id = ?", jobId);
		sqlSession.clearCache();
		runner.run(jobId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("FAILED")).andExpect(jsonPath("$.error.code").value("EXPERIENCE_NOT_FOUND"));
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void experience_id가_비워진_실행_중_작업도_FK_오류_없이_EXPERIENCE_NOT_FOUND로_FAILED() throws Exception {
		// 경험 삭제가 진행 중인 작업의 experience_id 를 비운 경우
		long jobId = insertSkillTagJob(tester, exp, "detached-running");
		jdbc.update("UPDATE ai_job SET status = 'PENDING', experience_id = NULL WHERE id = ?", jobId);
		sqlSession.clearCache();
		runner.run(jobId);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isOk())
				.andExpect(jsonPath("$.status").value("FAILED")).andExpect(jsonPath("$.error.code").value("EXPERIENCE_NOT_FOUND"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill_tag_suggestion WHERE ai_job_id = ?", Integer.class, jobId)).isZero();
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 태그_없이_저장한_경험도_추천을_받고_수락하면_태그가_붙는다() throws Exception {
		// QA2: 역량 태그를 먼저 저장하지 않아도 된다. 태그 0개로 저장 → 추천 요청 → 수락
		String body = "{\"doneDate\":\"2026-11-02\",\"type\":\"PROJECT\",\"task\":\"스프링으로 API 구현\",\"competencies\":[]}";
		long created = id(mockMvc.perform(post("/api/experiences").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(body))
				.andExpect(status().isCreated()));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Integer.class, created)).isZero();

		answer(good());
		request(created, "no-tags-1").andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED"));
		String list = mockMvc.perform(get("/api/experiences/" + created + "/skill-tags")).andExpect(status().isOk())
				.andExpect(jsonPath("$.items.length()").value(2)).andReturn().getResponse().getContentAsString();
		long suggestionId = objectMapper.readTree(list).get("items").get(0).get("id").asLong();
		decide(created, suggestionId, "{\"decision\":\"ACCEPTED\"}").andExpect(status().isOk());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM experience_competency WHERE experience_id = ?", Integer.class, created)).isEqualTo(1);
	}

	// ---- 키·한도 ----

	@Test
	void 같은_키는_같은_작업을_주고_다른_경험에_쓰면_409() throws Exception {
		answer(good());
		long first = id(request(exp, "same"));
		long second = id(request(exp, "same"));
		assertThat(second).isEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString());

		long another = insertExperience(tester, "다른 경험", null);
		request(another, "same").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 실행_중인_작업에_같은_키로_다시_요청하면_같은_작업을_주고_새_작업도_모델_호출도_없다() throws Exception {
		answer(good());
		long first = id(request(exp, "running"));
		// 화면의 [결과 다시 보기]처럼 작업이 RUNNING 인 동안 같은 키로 다시 요청한다.
		jdbc.update("UPDATE ai_job SET status = 'RUNNING' WHERE id = ?", first);
		sqlSession.clearCache();
		int rows = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class);

		long again = id(request(exp, "running").andExpect(jsonPath("$.status").value("RUNNING"))
				.andExpect(jsonPath("$.finishedAt").doesNotExist()));

		assertThat(again).isEqualTo(first);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Integer.class)).isEqualTo(rows); // 새 작업도 하루 한도 소모도 없다
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	@Test
	void 하루_한도에_센다() throws Exception {
		for (int i = 0; i < 20; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key, experience_id) VALUES (?, 'SKILL_TAG', 'FAILED', ?, ?)",
					tester, "seed-" + i, exp);
		}
		sqlSession.clearCache();
		request(exp, "k1").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 경험을_지워도_작업_행은_남아_하루_한도에_계속_센다() throws Exception {
		// 만들고 → 추천 요청 → 경험 삭제를 되풀이해 한도를 피하지 못해야 한다 (Codex PR #246 P2)
		for (int i = 0; i < 19; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key) VALUES (?, 'BRIEFING', 'FAILED', ?)",
					tester, "seed-" + i);
		}
		answer(good());
		long jobId = id(request(exp, "detach-1")); // 20번째 작업
		sqlSession.clearCache();

		experienceService.delete(tester, exp);
		sqlSession.clearCache();

		// 작업 행은 남고 대상 경험만 비워진다. 결과·호출 기록은 지워진다.
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE id = ?", Integer.class, jobId)).isEqualTo(1);
		assertThat(jdbc.queryForObject("SELECT experience_id FROM ai_job WHERE id = ?", Long.class, jobId)).isNull();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_result WHERE ai_job_id = ?", Integer.class, jobId)).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_call_log WHERE ai_job_id = ?", Integer.class, jobId)).isZero();
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill_tag_suggestion WHERE ai_job_id = ?", Integer.class, jobId)).isZero();

		// 지운 경험의 작업을 조회하면 추천 결과를 숨기고 EXPERIENCE_NOT_FOUND 로 FAILED 를 준다 (500 아님)
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.result").doesNotExist()).andExpect(jsonPath("$.error.code").value("EXPERIENCE_NOT_FOUND"));

		// 새 경험으로 다시 요청해도 20번을 이미 썼으므로 429
		long again = insertExperience(tester, "새 경험", null);
		sqlSession.clearCache();
		request(again, "detach-2").andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
	}

	// ---- 저장 전 글로 받는 추천 (experienceText) ----

	@Test
	void 저장_전_글로_추천을_받으면_결과만_주고_추천_행과_경험은_만들지_않는다() throws Exception {
		answer(good());
		long jobId = id(textRequest("{\"feature\":\"SKILL_TAG\",\"experienceType\":\"PROJECT\",\"experienceText\":\"  직접 쿼리를 짰다  \"}", "t1")
				.andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("SUCCEEDED")));
		mockMvc.perform(get("/api/ai-jobs/" + jobId)).andExpect(status().isOk())
				.andExpect(jsonPath("$.result.suggestions.length()").value(2))
				.andExpect(jsonPath("$.result.suggestions[0].competencyName").exists())
				.andExpect(jsonPath("$.result.promptVersion").value("skill-tag-v1"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill_tag_suggestion WHERE ai_job_id = ?", Long.class, jobId)).isZero();
		assertThat(jdbc.queryForObject("SELECT prompt_version FROM ai_job WHERE id = ?", String.class, jobId)).isEqualTo("skill-tag-v1");
		ArgumentCaptor<String> prompt = ArgumentCaptor.forClass(String.class);
		verify(aiChatClient).complete(anyString(), prompt.capture());
		assertThat(prompt.getValue()).contains("직접 쿼리를 짰다", "PROJECT").doesNotContain("tester", "홍길동");
	}

	@Test
	void 저장_전_글이_비었거나_너무_길면_400이고_모델도_한도도_쓰지_않는다() throws Exception {
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceText\":\"   \"}", "t1").andExpect(status().isBadRequest())
				.andExpect(jsonPath("$.code").value("EXPERIENCE_TEXT_REQUIRED"));
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceText\":\"" + "가".repeat(3001) + "\"}", "t2")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("EXPERIENCE_TEXT_TOO_LONG"));
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceType\":\"NOPE\",\"experienceText\":\"글\"}", "t3")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
		verifyNoInteractions(aiChatClient);
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job", Long.class)).isZero();
	}

	@Test
	@WithAnonymousUser
	void 비회원은_저장_전_글_추천도_401() throws Exception {
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceText\":\"글\"}", "t1").andExpect(status().isUnauthorized());
		verifyNoInteractions(aiChatClient);
	}

	@Test
	void 저장_전_글_추천도_하루_한도_1회로_세고_한도를_넘으면_429() throws Exception {
		answer(good());
		long before = jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE owner_id = ?", Long.class, tester);
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceText\":\"글 하나\"}", "t1").andExpect(status().isAccepted());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE owner_id = ?", Long.class, tester)).isEqualTo(before + 1);
		for (int i = 0; i < 19; i++) {
			jdbc.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key) VALUES (?, 'BRIEFING', 'FAILED', ?)", tester, "seed-" + i);
		}
		sqlSession.clearCache();
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceText\":\"글 둘\"}", "t2").andExpect(status().isTooManyRequests())
				.andExpect(jsonPath("$.code").value("AI_RATE_LIMITED"));
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
	}

	@Test
	void 저장_전_글_추천_같은_키는_같은_작업이고_다른_글에_쓰면_409() throws Exception {
		answer(good());
		String body = "{\"feature\":\"SKILL_TAG\",\"experienceText\":\"같은 글\"}";
		long first = id(textRequest(body, "same"));
		long second = id(textRequest(body, "same"));
		assertThat(second).isEqualTo(first);
		verify(aiChatClient, times(1)).complete(anyString(), anyString());
		textRequest("{\"feature\":\"SKILL_TAG\",\"experienceText\":\"다른 글\"}", "same").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		// 같은 키를 경험 id 요청에 쓰는 것도 막는다
		request(exp, "same").andExpect(status().isConflict());
	}

	ResultActions textRequest(String body, String key) throws Exception {
		return postJob(body, key);
	}

	// ---- 도우미 ----

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString())).thenReturn(new AiCompletion(content, 200));
	}

	String good() {
		return """
				{"suggestions": [
				 {"competencyId": 1, "level": 2, "reason": "직접 API 를 만들고 배포했습니다."},
				 {"competencyId": 3, "level": 1, "reason": "데이터 입출력을 구현했습니다."}]}""";
	}

	ResultActions request(long experienceId, String key) throws Exception {
		return postJob("{\"feature\":\"SKILL_TAG\",\"experienceId\":" + experienceId + "}", key);
	}

	ResultActions postJob(String body, String key) throws Exception {
		return mockMvc.perform(post("/api/ai-jobs").with(this::realCsrf).header("Idempotency-Key", key)
				.contentType(MediaType.APPLICATION_JSON).content(body));
	}

	ResultActions decide(long experienceId, long suggestionId, String body) throws Exception {
		return mockMvc.perform(patch("/api/experiences/" + experienceId + "/skill-tags/" + suggestionId).with(this::realCsrf)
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

	/** 내가 받은 가장 최근 작업의 rank 번째 추천 id. */
	long suggestion(long experienceId, int rank) {
		return jdbc.queryForObject("SELECT id FROM skill_tag_suggestion WHERE experience_id = ? AND suggestion_rank = ?"
				+ " ORDER BY ai_job_id DESC LIMIT 1", Long.class, experienceId, rank);
	}

	int tagLevel(long experienceId, long competencyId) {
		return jdbc.queryForObject("SELECT level FROM experience_competency WHERE experience_id = ? AND competency_id = ?",
				Integer.class, experienceId, competencyId);
	}

	String snapshotStatus(long snapshotId) {
		return jdbc.queryForObject("SELECT status FROM analysis_snapshot WHERE id = ?", String.class, snapshotId);
	}

	long insertSnapshot(long userId, String start, String end, String status) {
		jdbc.update("INSERT INTO analysis_snapshot (user_id, period_start, period_end, input_revision, formula_version, dictionary_version, status)"
				+ " VALUES (?, ?, ?, 1, 'f1', 'd1', ?)", userId, start, end, status);
		return jdbc.queryForObject("SELECT MAX(id) FROM analysis_snapshot", Long.class);
	}

	long insertUser(String loginId, String name, String nickname) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId, name,
				nickname);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertExperience(long userId, String task, String outputLink) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task, output_link) VALUES (?, '2026-11-02', 'PROJECT', ?, ?)",
				userId, task, outputLink);
		return jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
	}

	long insertSkillTagJob(long ownerId, long experienceId, String key) {
		jdbc.update("INSERT INTO ai_job (owner_id, experience_id, feature, status, idempotency_key) VALUES (?, ?, 'SKILL_TAG', 'SUCCEEDED', ?)",
				ownerId, experienceId, key);
		return jdbc.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
	}

	long insertSuggestion(long experienceId, long jobId, long competencyId, int rank) {
		jdbc.update("INSERT INTO skill_tag_suggestion (experience_id, ai_job_id, competency_id, experience_revision,"
				+ " suggestion_rank, suggested_level) VALUES (?, ?, ?, 1, ?, 2)", experienceId, jobId, competencyId, rank);
		return jdbc.queryForObject("SELECT MAX(id) FROM skill_tag_suggestion", Long.class);
	}
}
