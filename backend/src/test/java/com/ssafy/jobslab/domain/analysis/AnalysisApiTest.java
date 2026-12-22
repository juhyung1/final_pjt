package com.ssafy.jobslab.domain.analysis;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 2축 분석 API. H2 에 역량 사전 v1 시드가 있고, 경험·체크아웃은 테스트마다 넣고 되돌린다.
 * 기간 11/01~11/14 에 넣는 기록과 기대값:
 * <ul>
 * <li>백엔드(1, 역량 7개): 경험 2건, 역량1 최고 2·역량2 2·역량4 1 → 100×5/14 = 35.7.
 * 선호 11/02 (4,5)→4.5, 11/03 3 → 평균 3.75 → 68.75 → 68.8. → EXPAND_EXPERIENCE</li>
 * <li>프론트엔드(2): 역량2(인터페이스 구현) 경험 1건 → EXPERIENCE_COUNT_LT_2</li>
 * <li>QA(4): 기록 없음 → NO_EVIDENCE</li>
 * </ul>
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class AnalysisApiTest {

	static final String PERIOD = """
			{"periodStart":"2026-11-01","periodEnd":"2026-11-14"}""";

	@Autowired
	MockMvc mockMvc;

	@Autowired
	JdbcTemplate jdbc;

	@Autowired
	ObjectMapper objectMapper;

	/** 테스트 전체가 한 트랜잭션이라 MyBatis 1차 캐시가 남는다. JdbcTemplate 으로 원본을 바꾼 뒤 비운다. */
	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	long e1;
	long e2;
	long checkinDeleted;

	@BeforeEach
	void setUp() {
		long tester = insertUser("tester");
		insertUser("other");
		e1 = insertExperience(tester, "2026-11-02", "회원 API 만들기");
		e2 = insertExperience(tester, "2026-11-03", "주문 조회 쿼리 튜닝");
		long outOfPeriod = insertExperience(tester, "2026-11-20", "기간 밖 경험");
		tag(e1, 1, 2);
		tag(e1, 4, 1);
		tag(e2, 1, 1);
		tag(e2, 2, 2);
		tag(outOfPeriod, 3, 2);
		checkinDeleted = insertCheckin(tester, e1, 1L, 4, "2026-11-02");
		insertCheckin(tester, e1, 1L, 5, "2026-11-02");
		insertCheckin(tester, e2, 1L, 3, "2026-11-03");
		insertCheckin(tester, e2, 1L, null, "2026-11-04"); // 답을 건너뜀 → 제외
		insertCheckin(tester, e2, null, 5, "2026-11-05"); // 직무 미선택 → 제외
	}

	@Test
	void 분석_실행은_201과_직무별_점수_사분면_보류_이유를_준다() throws Exception {
		createAnalysis(null)
				.andExpect(status().isCreated())
				.andExpect(header().string("Location", org.hamcrest.Matchers.startsWith("/api/analyses/")))
				.andExpect(jsonPath("$.status").value("CURRENT"))
				.andExpect(jsonPath("$.formulaVersion").value("f1"))
				.andExpect(jsonPath("$.dictionaryVersion").value("v1"))
				.andExpect(jsonPath("$.scores", hasSize(4)))
				.andExpect(jsonPath("$.scores[0].jobRoleName").value("백엔드"))
				.andExpect(jsonPath("$.scores[0].experienceScore").value(35.7))
				.andExpect(jsonPath("$.scores[0].preferenceScore").value(68.8))
				.andExpect(jsonPath("$.scores[0].evidenceCount").value(2))
				.andExpect(jsonPath("$.scores[0].preferenceDays").value(2))
				.andExpect(jsonPath("$.scores[0].quadrant").value("EXPAND_EXPERIENCE"))
				.andExpect(jsonPath("$.scores[0].holdReason").doesNotExist())
				.andExpect(jsonPath("$.scores[1].experienceScore").doesNotExist())
				.andExpect(jsonPath("$.scores[1].holdReason").value("EXPERIENCE_COUNT_LT_2"))
				.andExpect(jsonPath("$.scores[3].holdReason").value("NO_EVIDENCE"));
	}

	@Test
	void 같은_Idempotency_Key는_같은_분석을_주고_다른_기간이면_409() throws Exception {
		long first = id(createAnalysis("key-same"));
		long second = id(createAnalysis("key-same"));
		org.assertj.core.api.Assertions.assertThat(second).isEqualTo(first);
		org.assertj.core.api.Assertions.assertThat(jdbc.queryForObject(
				"SELECT COUNT(*) FROM analysis_snapshot WHERE id >= ?", Long.class, first)).isEqualTo(1L);

		mockMvc.perform(post("/api/analyses").with(this::realCsrf).header("Idempotency-Key", "key-same")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-13\"}"))
				.andExpect(status().isConflict())
				.andExpect(jsonPath("$.code").value("IDEMPOTENCY_KEY_REUSED"));
	}

	@Test
	void 잘못된_기간은_400() throws Exception {
		postBody("{\"periodStart\":\"2026-11-14\",\"periodEnd\":\"2026-11-01\"}")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
		postBody("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2999-01-01\"}")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PERIOD"));
		postBody("{\"periodStart\":\"2026-11-01\"}")
				.andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
	}

	@Test
	void 분석한_적이_없으면_latest는_404_ANALYSIS_NOT_FOUND() throws Exception {
		mockMvc.perform(get("/api/analyses/latest"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
	}

	@Test
	void latest_상세_이력은_내_분석만_준다() throws Exception {
		createAnalysis(null);
		long latest = id(createAnalysis(null));
		mockMvc.perform(get("/api/analyses/latest")).andExpect(jsonPath("$.id").value(latest));
		mockMvc.perform(get("/api/analyses/" + latest)).andExpect(status().isOk());
		mockMvc.perform(get("/api/analyses").param("size", "1"))
				.andExpect(jsonPath("$.content", hasSize(1)))
				.andExpect(jsonPath("$.content[0].id").value(latest))
				.andExpect(jsonPath("$.totalElements").value(2));
	}

	@Test
	void 다른_사람의_분석은_404() throws Exception {
		long mine = id(createAnalysis(null));
		mockMvc.perform(get("/api/analyses/" + mine).with(
				org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("other")))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
	}

	@Test
	void 근거는_경험_역량_태그와_체크아웃을_날짜순으로_준다() throws Exception {
		long id = id(createAnalysis(null));
		mockMvc.perform(get("/api/analyses/" + id + "/roles/1/evidence"))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.jobRoleName").value("백엔드"))
				.andExpect(jsonPath("$.items", hasSize(5)))
				.andExpect(jsonPath("$.items[0].sourceType").value("EXPERIENCE"))
				.andExpect(jsonPath("$.items[0].title").value("회원 API 만들기"))
				.andExpect(jsonPath("$.items[0].competencies", hasSize(2)))
				.andExpect(jsonPath("$.items[0].competencies[0].level").value(2))
				// 역량 id 는 경험 id 가 아니라 태그한 역량(1, 4)이다
				.andExpect(jsonPath("$.items[0].competencies[0].competencyId").value(1))
				.andExpect(jsonPath("$.items[0].competencies[1].competencyId").value(4))
				.andExpect(jsonPath("$.items[0].competencies[1].level").value(1))
				.andExpect(jsonPath("$.items[1].sourceType").value("CHECKIN"))
				.andExpect(jsonPath("$.items[1].retryIntent").isNumber())
				.andExpect(jsonPath("$.nextQuestions", hasSize(0)));
		mockMvc.perform(get("/api/analyses/" + id + "/roles/4/evidence"))
				.andExpect(jsonPath("$.items", hasSize(0)))
				.andExpect(jsonPath("$.nextQuestions", hasSize(1)));
		mockMvc.perform(get("/api/analyses/" + id + "/roles/999/evidence"))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
	}

	@Test
	void 근거_경험을_고치면_STALE_근거를_지우면_INVALIDATED() throws Exception {
		long id = id(createAnalysis(null));
		jdbc.update("UPDATE experience SET revision = revision + 1 WHERE id = ?", e2);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + id)).andExpect(jsonPath("$.status").value("STALE"));
		jdbc.update("DELETE FROM checkin WHERE id = ?", checkinDeleted);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/" + id)).andExpect(jsonPath("$.status").value("INVALIDATED"));
	}

	@Test
	void 전후_비교는_직무별_두_축_변화와_후_분석에만_있는_근거를_준다() throws Exception {
		long before = id(postBody("""
				{"periodStart":"2026-11-01","periodEnd":"2026-11-02"}"""));
		long after = id(createAnalysis(null));
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + before).param("after", "" + after))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.before.id").value(before))
				.andExpect(jsonPath("$.before.periodEnd").value("2026-11-02"))
				.andExpect(jsonPath("$.after.id").value(after))
				.andExpect(jsonPath("$.roles", hasSize(4)))
				.andExpect(jsonPath("$.roles[0].jobRoleName").value("백엔드"))
				.andExpect(jsonPath("$.roles[0].experience.before").doesNotExist())
				.andExpect(jsonPath("$.roles[0].experience.after").value(35.7))
				.andExpect(jsonPath("$.roles[0].preference.after").value(68.8))
				.andExpect(jsonPath("$.roles[0].quadrant.before").doesNotExist())
				.andExpect(jsonPath("$.roles[0].quadrant.after").value("EXPAND_EXPERIENCE"))
				.andExpect(jsonPath("$.roles[0].holdReason.before").isString())
				// 백엔드: 11-03 경험(e2)과 11-03 체크아웃이 새로 생겼다. 11-02 것은 전에도 있었다.
				.andExpect(jsonPath("$.newEvidence[?(@.jobRoleId == 1)]", hasSize(2)))
				.andExpect(jsonPath("$.newEvidence[?(@.jobRoleId == 1 && @.sourceType == 'EXPERIENCE')].sourceId")
						.value(org.hamcrest.Matchers.contains((int) e2)))
				.andExpect(jsonPath("$.newEvidence[?(@.jobRoleId == 1 && @.date == '2026-11-02')]", hasSize(0)));
	}

	@Test
	void before_뒤에_태그를_고친_경험은_새_근거로_본다() throws Exception {
		long before = id(createAnalysis(null));
		// e1 에 다른 직무 역량(3)을 붙이며 고친다. 지금 태그로 before 를 다시 맞추면 새 근거에서 빠지던 경우.
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 3, 2)", e1);
		jdbc.update("UPDATE experience SET revision = revision + 1 WHERE id = ?", e1);
		sqlSession.clearCache();
		long after = id(postBody("""
				{"periodStart":"2026-11-01","periodEnd":"2026-11-13"}"""));
		Long role = jdbc.queryForObject(
				"SELECT MIN(job_role_id) FROM role_competency WHERE competency_id = 3", Long.class);
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + before).param("after", "" + after))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.newEvidence[?(@.jobRoleId == " + role + " && @.sourceId == " + e1
						+ " && @.sourceType == 'EXPERIENCE')]", hasSize(1)))
				// 고치지 않은 체크아웃은 그대로 새 근거가 아니다.
				.andExpect(jsonPath("$.newEvidence[?(@.jobRoleId == 1 && @.sourceType == 'CHECKIN')]", hasSize(0)));
	}

	@Test
	void 두_분석_뒤에_고친_기록은_새_근거를_만들지_않는다() throws Exception {
		long before = id(postBody("""
				{"periodStart":"2026-11-01","periodEnd":"2026-11-13"}"""));
		long after = id(createAnalysis(null));
		// 두 분석이 끝난 뒤 e1 에 다른 직무 역량을 붙이며 고친다.
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 3, 2)", e1);
		jdbc.update("UPDATE experience SET revision = revision + 1 WHERE id = ?", e1);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + before).param("after", "" + after))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.newEvidence", hasSize(0)));
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + after).param("after", "" + after))
				.andExpect(jsonPath("$.newEvidence", hasSize(0)));
	}

	@Test
	void after_뒤에_고친_기록은_다른_직무의_새_근거로_옮겨_가지_않는다() throws Exception {
		long before = id(postBody("""
				{"periodStart":"2026-11-01","periodEnd":"2026-11-02"}"""));
		long after = id(createAnalysis(null));
		// after 에만 있는 e2 에 다른 직무 역량을 붙이며 고친다.
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 3, 2)", e2);
		jdbc.update("UPDATE experience SET revision = revision + 1 WHERE id = ?", e2);
		sqlSession.clearCache();
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + before).param("after", "" + after))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.after.status").value("STALE"))
				.andExpect(jsonPath("$.newEvidence[?(@.sourceType == 'EXPERIENCE' && @.sourceId == " + e2 + ")]",
						hasSize(0)))
				// 고치지 않은 11-03 체크아웃은 그대로 새 근거다.
				.andExpect(jsonPath("$.newEvidence[?(@.jobRoleId == 1 && @.sourceType == 'CHECKIN')]", hasSize(1)));
	}

	@Test
	void 전후_비교는_남의_분석이면_404_값이_없으면_400() throws Exception {
		long mine = id(createAnalysis(null));
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + mine).param("after", "" + mine).with(
				org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user("other")))
				.andExpect(status().isNotFound())
				.andExpect(jsonPath("$.code").value("ANALYSIS_NOT_FOUND"));
		mockMvc.perform(get("/api/analyses/compare").param("before", "" + mine))
				.andExpect(status().isBadRequest());
	}

	@Test
	@WithMockUser(username = "nobody")
	void users에_없는_로그인_아이디는_401() throws Exception {
		mockMvc.perform(get("/api/analyses/latest")).andExpect(status().isUnauthorized());
	}

	// ---- 도우미 ----

	/**
	 * 실제 화면처럼 XSRF-TOKEN 쿠키를 받아 X-XSRF-TOKEN 헤더로 돌려보낸다.
	 * SecurityMockMvcRequestPostProcessors.csrf() 는 공유 컨텍스트의 CsrfFilter 저장소를 바꿔 끼워
	 * 같은 컨텍스트를 쓰는 ApiSmokeTest 의 쿠키 발급 테스트를 깨뜨려서 쓰지 않는다.
	 */
	org.springframework.mock.web.MockHttpServletRequest realCsrf(org.springframework.mock.web.MockHttpServletRequest request) {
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

	ResultActions createAnalysis(String key) throws Exception {
		var request = post("/api/analyses").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(PERIOD);
		if (key != null) {
			request.header("Idempotency-Key", key);
		}
		return mockMvc.perform(request);
	}

	ResultActions postBody(String body) throws Exception {
		return mockMvc.perform(post("/api/analyses").with(this::realCsrf).contentType(MediaType.APPLICATION_JSON).content(body));
	}

	long id(ResultActions result) throws Exception {
		JsonNode node = objectMapper.readTree(result.andReturn().getResponse().getContentAsString());
		return node.get("id").asLong();
	}

	long insertUser(String loginId) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId,
				loginId, loginId);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertExperience(long userId, String doneDate, String task) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, ?, 'PROJECT', ?)", userId,
				java.sql.Date.valueOf(doneDate), task);
		return jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
	}

	void tag(long experienceId, long competencyId, int level) {
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, ?, ?)",
				experienceId, competencyId, level);
	}

	long insertCheckin(long userId, long experienceId, Long jobRoleId, Integer retryIntent, String doneDate) {
		jdbc.update("INSERT INTO checkin (user_id, experience_id, job_role_id, reason, retry_intent, immersion, done_date)"
				+ " VALUES (?, ?, ?, 'DONE', ?, 3, ?)", userId, experienceId, jobRoleId, retryIntent,
				java.sql.Date.valueOf(doneDate));
		return jdbc.queryForObject("SELECT MAX(id) FROM checkin", Long.class);
	}

}
