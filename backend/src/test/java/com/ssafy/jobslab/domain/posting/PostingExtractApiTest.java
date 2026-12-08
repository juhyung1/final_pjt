package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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

/**
 * W2-09 JL05 공고 요구 역량 AI 추출(EXTRACT)·검수(A-02)·기술 목록. 모델 호출은 가짜(AiChatClient mock)다.
 * 역량 1·3·5 는 사전 v1 시드에 있다.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "admin", roles = "ADMIN")
class PostingExtractApiTest {

	static final String BODY = """
			[자격 요건]
			- Java와 Spring Boot 기반 서버 개발 경험 3년 이상
			- 원활한   협업과
			커뮤니케이션 능력
			[우대 사항]
			- Kubernetes 운영 경험""";

	/** 2건이 남고 3건(같은 기술 중복, 없는 역량, 본문에 없는 인용)이 버려진다. */
	static final String RESPONSE = """
			{"requirements": [
			  {"competencyId": 1, "skill": "Spring Boot", "requirementType": "REQUIRED",
			   "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"},
			  {"competencyId": 1, "skill": "spring boot", "requirementType": "REQUIRED",
			   "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"},
			  {"competencyId": 3, "skill": null, "requirementType": "unspecified",
			   "quote": "원활한 협업과 커뮤니케이션 능력"},
			  {"competencyId": 999, "skill": "Go", "requirementType": "REQUIRED", "quote": "Kubernetes 운영 경험"},
			  {"competencyId": 5, "skill": "Kubernetes", "requirementType": "PREFERRED", "quote": "쿠버네티스 운영 경험"}
			]}""";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	@Autowired
	com.ssafy.jobslab.global.client.ai.AiProperties properties;

	@MockitoBean
	AiChatClient aiChatClient;

	long posting;

	@BeforeEach
	void setUp() {
		insertUser("admin");
		insertUser("tester");
		posting = insertPosting(BODY);
	}

	@Test
	void 추출하면_검증을_통과한_항목만_검수_대기로_저장한다() throws Exception {
		answer(RESPONSE);
		extract(posting, "k1").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.feature").value("EXTRACT"))
				.andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.postingId").value(posting))
				.andExpect(jsonPath("$.result.droppedCount").value(3))
				.andExpect(jsonPath("$.result.requirements", hasSize(2)))
				.andExpect(jsonPath("$.result.requirements[1].requirementType").value("UNSPECIFIED"))
				// 공백만 다른 인용은 원문 그대로의 글과 위치로 바꿔 저장한다
				.andExpect(jsonPath("$.result.requirements[1].quote").value("원활한   협업과\n커뮤니케이션 능력"));

		Long skill = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'Spring Boot'", Long.class);
		assertThat(jdbc.queryForObject("SELECT competency_id FROM skill WHERE id = ?", Long.class, skill)).isEqualTo(1L);
		assertThat(jdbc.queryForList("SELECT skill_id FROM posting_requirement WHERE posting_id = ?"
				+ " AND review_status = 'PENDING' AND extracted_by = 'AI' ORDER BY id", Long.class, posting))
				.containsExactly(skill, null);
		Integer start = jdbc.queryForObject("SELECT quote_start FROM posting_requirement WHERE posting_id = ?"
				+ " AND skill_id IS NULL", Integer.class, posting);
		assertThat(start).isEqualTo(BODY.indexOf("원활한"));
		assertThat(jdbc.queryForObject("SELECT posting_id FROM ai_job WHERE feature = 'EXTRACT'", Long.class))
				.isEqualTo(posting);

		// 검수 전에는 공고 상세에 보이지 않는다
		mockMvc.perform(get("/api/postings/{id}", posting)).andExpect(jsonPath("$.requirements", hasSize(0)));
	}

	@Test
	void 다시_추출하면_검수_전_항목만_바꾸고_검수한_것은_남긴다() throws Exception {
		answer(RESPONSE);
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));
		long springId = jdbc.queryForObject("SELECT id FROM posting_requirement WHERE posting_id = ?"
				+ " AND skill_id IS NOT NULL", Long.class, posting);
		review(springId, "{\"reviewStatus\": \"APPROVED\"}").andExpect(status().isOk());

		extract(posting, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED"));
		sqlSession.clearCache();
		assertThat(jdbc.queryForList("SELECT review_status FROM posting_requirement WHERE posting_id = ? ORDER BY id",
				String.class, posting)).containsExactly("APPROVED", "PENDING");
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill WHERE name = 'Spring Boot'", Integer.class))
				.isEqualTo(1);
	}

	@Test
	void 기술은_이름이나_별칭으로_찾고_대소문자를_무시한다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (2, 'JavaScript')");
		long js = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'JavaScript'", Long.class);
		jdbc.update("INSERT INTO skill_alias (skill_id, alias) VALUES (?, 'JS')", js);
		answer("""
				{"requirements": [{"competencyId": 1, "skill": "js", "requirementType": "REQUIRED",
				  "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill", Integer.class)).isEqualTo(1);
		assertThat(jdbc.queryForMap("SELECT competency_id, skill_id FROM posting_requirement WHERE posting_id = ?",
				posting)).containsEntry("COMPETENCY_ID", null).containsEntry("SKILL_ID", js);
	}

	@Test
	void 점_하이픈_공백만_다른_기술_이름은_같은_기술로_찾는다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (1, 'Spring Boot')");
		long boot = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'Spring Boot'", Long.class);
		answer("""
				{"requirements": [{"competencyId": 1, "skill": "Spring-Boot", "requirementType": "REQUIRED",
				  "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill", Integer.class)).isEqualTo(1);
		assertThat(jdbc.queryForObject("SELECT skill_id FROM posting_requirement WHERE posting_id = ?", Long.class,
				posting)).isEqualTo(boot);
	}

	@Test
	void 별칭도_점_하이픈_공백을_무시하고_찾되_이름이_별칭보다_먼저다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (1, 'Spring'), (1, 'Spring Boot')");
		long spring = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'Spring'", Long.class);
		long boot = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'Spring Boot'", Long.class);
		// 'Spring Boot' 라는 이름이 이미 있으면 같은 글자의 별칭이 다른 기술에 붙어 있어도 이름 쪽이 이긴다
		jdbc.update("INSERT INTO skill_alias (skill_id, alias) VALUES (?, 'Spring-Boot')", spring);
		answer("""
				{"requirements": [{"competencyId": 1, "skill": "SpringBoot", "requirementType": "REQUIRED",
				  "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill", Integer.class)).isEqualTo(2);
		// 허용 목록의 Spring(UNSPECIFIED)도 더해지므로 AI 가 뽑은 REQUIRED 항목으로 본다
		assertThat(jdbc.queryForObject("SELECT skill_id FROM posting_requirement WHERE posting_id = ?"
				+ " AND requirement_type = 'REQUIRED'", Long.class, posting)).isEqualTo(boot);
	}

	@Test
	void 허용_목록_이름은_AI가_안_뽑아도_UNSPECIFIED로_더하고_추출_전용_모델과_temperature로_부른다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (1, 'Java'), (5, 'Kubernetes'), (1, 'Rust')");
		long java = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'Java'", Long.class);
		answer("""
				{"requirements": [{"competencyId": 1, "skill": "Spring Boot", "requirementType": "REQUIRED",
				  "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.promptVersion").value("extract-v6"));

		// Spring Boot(AI), Java·Kubernetes(허용 목록, 사전에 있음), Spring(사전에 없어 건너뜀), Rust(허용 목록에 없음)
		assertThat(jdbc.queryForList("SELECT CONCAT(s.name, ':', r.requirement_type) FROM posting_requirement r"
				+ " JOIN skill s ON s.id = r.skill_id WHERE r.posting_id = ? AND r.extracted_by = 'AI' ORDER BY r.id",
				String.class, posting)).containsExactlyInAnyOrder("Spring Boot:REQUIRED", "Java:UNSPECIFIED",
						"Kubernetes:UNSPECIFIED");
		assertThat(jdbc.queryForObject("SELECT quote FROM posting_requirement WHERE skill_id = ?", String.class, java))
				.isEqualTo("- Java와 Spring Boot 기반 서버 개발 경험 3년 이상");
		verify(aiChatClient).complete(anyString(), anyString(), eq(properties.extractModel()), eq(0.0));
		verify(aiChatClient, never()).complete(anyString(), anyString());
	}

	@Test
	void 캐시가_맞아도_허용_목록_이름은_지금_사전으로_다시_더한다() throws Exception {
		answer("""
				{"requirements": [{"competencyId": 1, "skill": "Spring Boot", "requirementType": "REQUIRED",
				  "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));
		// 처음에는 사전에 Java 가 없어 더해지지 않았다
		assertThat(jdbc.queryForList("SELECT s.name FROM posting_requirement r JOIN skill s ON s.id = r.skill_id"
				+ " WHERE r.posting_id = ?", String.class, posting)).containsExactly("Spring Boot");

		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (1, 'Java')");
		extract(posting, "k2").andExpect(jsonPath("$.status").value("SUCCEEDED"))
				.andExpect(jsonPath("$.result.requirements[?(@.skill == 'Java')].source").value("allowlist"));
		verify(aiChatClient, times(1)).complete(anyString(), anyString(), anyString(), anyDouble()); // 두 번째는 캐시
		assertThat(jdbc.queryForList("SELECT s.name || '' FROM posting_requirement r JOIN skill s ON s.id = r.skill_id"
				+ " WHERE r.posting_id = ? ORDER BY s.name", String.class, posting)).containsExactly("Java", "Spring Boot");
	}

	@Test
	void 글자가_더_붙은_이름은_다른_기술로_새로_만든다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (1, 'Java')");
		answer("""
				{"requirements": [{"competencyId": 1, "skill": "Spring Boot", "requirementType": "REQUIRED",
				  "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));

		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM skill", Integer.class)).isEqualTo(2);
	}

	@Test
	void 별칭과_원래_이름이_함께_오면_한_번만_저장한다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (2, 'JavaScript')");
		long js = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'JavaScript'", Long.class);
		jdbc.update("INSERT INTO skill_alias (skill_id, alias) VALUES (?, 'JS')", js);
		answer("""
				{"requirements": [
				  {"competencyId": 1, "skill": "JavaScript", "requirementType": "REQUIRED",
				   "quote": "Java와 Spring Boot 기반 서버 개발 경험 3년 이상"},
				  {"competencyId": 1, "skill": "JS", "requirementType": "PREFERRED", "quote": "Kubernetes 운영 경험"}
				]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("SUCCEEDED"));

		assertThat(jdbc.queryForList("SELECT requirement_type FROM posting_requirement WHERE posting_id = ?",
				String.class, posting)).containsExactly("REQUIRED");
	}

	@Test
	void 남는_항목이_없으면_한_번_다시_부르고_또_실패하면_FAILED() throws Exception {
		answer("""
				{"requirements": [{"competencyId": 1, "skill": null, "requirementType": "REQUIRED",
				  "quote": "본문에 없는 문장"}]}""");
		extract(posting, "k1").andExpect(jsonPath("$.status").value("FAILED"))
				.andExpect(jsonPath("$.error.code").value("AI_INVALID_OUTPUT"));
		verify(aiChatClient, times(2)).complete(anyString(), anyString(), anyString(), anyDouble());
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM posting_requirement", Integer.class)).isZero();
	}

	@Test
	void 요청_오류() throws Exception {
		extract(999999, null).andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("POSTING_NOT_FOUND"));
		extract(insertPosting(null), null).andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("POSTING_BODY_EMPTY"));
		verify(aiChatClient, never()).complete(anyString(), anyString(), anyString(), anyDouble());

		answer(RESPONSE);
		extract(posting, "same").andExpect(status().isAccepted());
		extract(insertPosting(BODY), "same").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
		// 일반 AI 작업 API 로는 추출을 요청할 수 없다
		mockMvc.perform(post("/api/ai-jobs").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON)
				.content("{\"feature\": \"EXTRACT\"}")).andExpect(status().isBadRequest());
	}

	@Test
	@WithMockUser(username = "tester")
	void 운영자가_아니면_403() throws Exception {
		extract(posting, null).andExpect(status().isForbidden());
		mockMvc.perform(get("/api/admin/requirements")).andExpect(status().isForbidden());
	}

	@Test
	void 검수_목록은_상태와_공고로_거른다() throws Exception {
		long other = insertPosting(BODY);
		long a = requirement(posting, 1L, null, "REQUIRED", "PENDING");
		requirement(posting, 3L, null, "PREFERRED", "APPROVED");
		long c = requirement(other, 5L, null, "REQUIRED", "PENDING");

		mockMvc.perform(get("/api/admin/requirements"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.content[*].id").value(contains((int) a, (int) c)))
				.andExpect(jsonPath("$.content[0].postingTitle").value("테스트 공고"))
				.andExpect(jsonPath("$.content[0].competencyName").exists())
				.andExpect(jsonPath("$.totalElements").value(2));
		mockMvc.perform(get("/api/admin/requirements").param("postingId", String.valueOf(other)))
				.andExpect(jsonPath("$.content[*].id").value(contains((int) c)));
		mockMvc.perform(get("/api/admin/requirements").param("reviewStatus", "APPROVED"))
				.andExpect(jsonPath("$.totalElements").value(1));
		mockMvc.perform(get("/api/admin/requirements").param("reviewStatus", "DONE"))
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REVIEW_STATUS"));
	}

	@Test
	void 승인_수정_제외() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (2, 'React')");
		long react = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'React'", Long.class);
		long a = requirement(posting, 1L, null, "REQUIRED", "PENDING");
		long b = requirement(posting, 3L, null, "PREFERRED", "PENDING");
		long c = requirement(posting, 5L, null, "REQUIRED", "PENDING");

		// 그대로 승인
		review(a, "{\"reviewStatus\": \"APPROVED\"}").andExpect(jsonPath("$.reviewStatus").value("APPROVED"));
		// 값을 바꾸면 APPROVED 로 보내도 EDITED. 기술을 고르면 역량은 기술의 역량
		review(b, "{\"reviewStatus\": \"APPROVED\", \"skillId\": " + react + ", \"requirementType\": \"REQUIRED\"}")
				.andExpect(jsonPath("$.reviewStatus").value("EDITED"))
				.andExpect(jsonPath("$.skillName").value("React"))
				.andExpect(jsonPath("$.competencyId").value(2))
				.andExpect(jsonPath("$.requirementType").value("REQUIRED"));
		review(c, "{\"reviewStatus\": \"EXCLUDED\"}").andExpect(jsonPath("$.reviewStatus").value("EXCLUDED"));

		// 승인·수정한 것만 공고 상세에 보인다
		mockMvc.perform(get("/api/postings/{id}", posting))
				.andExpect(jsonPath("$.requirements[*].id").value(contains((int) a, (int) b)));
		mockMvc.perform(get("/api/admin/requirements")).andExpect(jsonPath("$.totalElements").value(0));
	}

	@Test
	void 검수_요청_오류() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (2, 'React')");
		long react = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'React'", Long.class);
		long a = requirement(posting, 1L, null, "REQUIRED", "PENDING");

		review(999999, "{\"reviewStatus\": \"APPROVED\"}").andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("REQUIREMENT_NOT_FOUND"));
		review(a, "{\"reviewStatus\": \"PENDING\"}").andExpect(jsonPath("$.code").value("INVALID_REVIEW_STATUS"));
		review(a, "{}").andExpect(status().isBadRequest());
		review(a, "{\"reviewStatus\": \"EDITED\", \"requirementType\": \"MUST\"}")
				.andExpect(jsonPath("$.code").value("INVALID_REQUIREMENT_TYPE"));
		review(a, "{\"reviewStatus\": \"EDITED\", \"skillId\": 999999}")
				.andExpect(jsonPath("$.code").value("SKILL_NOT_FOUND"));
		review(a, "{\"reviewStatus\": \"EDITED\", \"competencyId\": 999999}")
				.andExpect(jsonPath("$.code").value("COMPETENCY_NOT_FOUND"));
		review(a, "{\"reviewStatus\": \"EDITED\", \"skillId\": " + react + ", \"competencyId\": 1}")
				.andExpect(jsonPath("$.code").value("SKILL_COMPETENCY_MISMATCH"));
	}

	@Test
	@WithMockUser(username = "tester")
	void 기술_목록은_이름과_별칭으로_찾는다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (2, 'JavaScript'), (1, 'Java'), (2, 'React')");
		long js = jdbc.queryForObject("SELECT id FROM skill WHERE name = 'JavaScript'", Long.class);
		jdbc.update("INSERT INTO skill_alias (skill_id, alias) VALUES (?, 'ECMAScript')", js);

		mockMvc.perform(get("/api/skills").param("keyword", "java"))
				.andExpect(jsonPath("$.content[*].name").value(contains("Java", "JavaScript")));
		mockMvc.perform(get("/api/skills").param("keyword", "ecma"))
				.andExpect(jsonPath("$.content[*].name").value(contains("JavaScript")))
				.andExpect(jsonPath("$.content[0].competencyName").exists());
		mockMvc.perform(get("/api/skills")).andExpect(jsonPath("$.totalElements").value(3));
	}

	@Test
	@WithAnonymousUser
	void 기술_목록은_비회원도_찾는다() throws Exception {
		jdbc.update("INSERT INTO skill (competency_id, name) VALUES (1, 'Java')");
		mockMvc.perform(get("/api/skills").param("keyword", "java")).andExpect(status().isOk())
				.andExpect(jsonPath("$.content[0].name").value("Java"));
	}

	void answer(String content) {
		when(aiChatClient.complete(anyString(), anyString(), anyString(), anyDouble())).thenReturn(new AiCompletion(content, 300));
	}

	@Test
	void 평가용_공고는_추출을_막고_작업을_만들지_않는다() throws Exception {
		jdbc.update("UPDATE job_posting SET eval_split = 'EVAL' WHERE id = ?", posting);
		answer(RESPONSE);
		extract(posting, "k-eval").andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("EVAL_POSTING_LOCKED"));
		assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM ai_job WHERE feature = 'EXTRACT'", Integer.class))
				.isZero();
		org.mockito.Mockito.verifyNoInteractions(aiChatClient);

		// 조정용 공고는 그대로 추출한다
		jdbc.update("UPDATE job_posting SET eval_split = 'TUNE' WHERE id = ?", posting);
		extract(posting, "k-tune").andExpect(status().isAccepted())
				.andExpect(jsonPath("$.status").value("SUCCEEDED"));
	}

	@Test
	void 잠금_전에_실패한_평가용_추출도_다시_시도할_수_없다() throws Exception {
		answer("""
				{"requirements": [{"competencyId": 1, "skill": null, "requirementType": "REQUIRED",
				  "quote": "본문에 없는 문장"}]}""");
		extract(posting, "k-fail").andExpect(jsonPath("$.status").value("FAILED"));
		long job = jdbc.queryForObject("SELECT MAX(id) FROM ai_job WHERE feature = 'EXTRACT'", Long.class);
		jdbc.update("UPDATE job_posting SET eval_split = 'EVAL' WHERE id = ?", posting);
		org.mockito.Mockito.clearInvocations(aiChatClient);

		mockMvc.perform(post("/api/ai-jobs/{id}/retry", job).with(this::realCsrf))
				.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EVAL_POSTING_LOCKED"));
		assertThat(jdbc.queryForObject("SELECT status FROM ai_job WHERE id = ?", String.class, job))
				.isEqualTo("FAILED");
		org.mockito.Mockito.verifyNoInteractions(aiChatClient);
	}

	ResultActions extract(long postingId, String key) throws Exception {
		var request = post("/api/admin/postings/{id}/extract", postingId).with(this::realCsrf);
		if (key != null) {
			request.header("Idempotency-Key", key);
		}
		return mockMvc.perform(request);
	}

	ResultActions review(long id, String json) throws Exception {
		return mockMvc.perform(patch("/api/admin/requirements/{id}", id).with(this::realCsrf)
				.contentType(MediaType.APPLICATION_JSON).content(json));
	}

	void insertUser(String loginId) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId,
				loginId, loginId);
	}

	long insertPosting(String body) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', 1, 'ANY', ?)", body);
		return jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	long requirement(long postingId, Long competencyId, Long skillId, String type, String reviewStatus) {
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, skill_id, requirement_type,"
				+ " quote, extracted_by, review_status) VALUES (?, ?, ?, ?, '인용', 'AI', ?)", postingId, competencyId,
				skillId, type, reviewStatus);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

	/** AiJobApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다. */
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

}
