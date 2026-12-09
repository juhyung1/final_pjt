package com.ssafy.jobslab.eval;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.global.client.ai.AiChatClient;

import tools.jackson.databind.ObjectMapper;

/** WT-04 자동 검사 도구가 네 가지 위반을 각각 잡고, 숨긴 결과는 세지 않는지 H2 로 확인한다. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
@WithMockUser(username = "tester")
class AiOutputAuditTest {

	@Autowired
	MockMvc mockMvc;
	@Autowired
	JdbcTemplate jdbc;
	@Autowired
	ObjectMapper objectMapper;
	@Autowired
	AiJobService aiJobService;
	@MockitoBean
	AiChatClient aiChatClient;
	@Autowired
	org.mybatis.spring.SqlSessionTemplate sqlSession;

	long tester;
	long mine;
	long theirs;
	long snapshot;
	int keys;

	@BeforeEach
	void setUp() throws Exception {
		tester = insertUser("tester");
		long other = insertUser("other");
		mine = insertExperience(tester);
		theirs = insertExperience(other);
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 2)", mine);
		snapshot = newSnapshot();
	}

	@Test
	void 네_가지_위반을_각각_잡고_숨긴_결과는_세지_않는다() {
		String ok = briefing("EXP-" + mine);
		job("BRIEFING", snapshot, ok);
		job("BRIEFING", snapshot, briefing("EXP-" + theirs)); // 남의 근거
		job("BRIEFING", snapshot, briefing("EXP-987654")); // 지워진 근거가 보임
		job("BRIEFING", snapshot, "{\"claims\":[],\"promptVersion\":\"briefing-v1\"}"); // 필드 빠짐(요약)
		job("BRIEFING", snapshot, "{\"summary\":\"s\",\"claims\":[],\"promptVersion\":\"briefing-v1\"}"); // 근거 없음: 정상
		jdbc.update("INSERT INTO experiment (owner_id, job_role_id, task, budget_minutes, status, after_snapshot_id)"
				+ " VALUES (?, 1, 't', 30, 'COMPLETED', ?)", tester, snapshot); // 회고 코칭이 보이려면 실험이 있어야 한다
		jdbc.update("INSERT INTO retrospective (experiment_id, actual) VALUES ((SELECT MAX(id) FROM experiment), 'a')");
		job("RETRO", snapshot, "{\"summary\":\"s\",\"claims\":[{\"text\":\"t\",\"evidenceIds\":[\"EXP-" + mine
				+ "\"]}],\"nextActions\":[\"\"],\"promptVersion\":\"retro-v1\"}"); // 빈 다음 행동
		job("EXPERIMENT", snapshot, """
				{"availableMinutes": 60, "promptVersion": "experiment-v1", "proposals": [
				  {"task": "a", "reason": "r", "budgetMinutes": 50, "expectedOutput": "o", "criterion": "c",
				   "retroQuestion": "q", "evidence": [{"id": "EXP-%d"}]},
				  {"task": "b", "reason": "r", "budgetMinutes": 30, "expectedOutput": "o", "criterion": " ",
				   "retroQuestion": "q", "evidence": [{"id": "EXP-%d"}]}]}""".formatted(mine, mine));
		job("EXPERIMENT", snapshot, """
				{"availableMinutes": 60, "promptVersion": "experiment-v1", "proposals": [
				  {"task": "a", "reason": "r", "budgetMinutes": 30, "expectedOutput": "o", "criterion": "c",
				   "retroQuestion": "q", "evidence": []}]}"""); // 근거가 없던 사용자: 정상
		job("EXPERIMENT", snapshot, """
				{"availableMinutes": 60, "promptVersion": "experiment-v1", "proposals": [
				  {"task": "a", "reason": "r", "budgetMinutes": 5, "expectedOutput": "o", "criterion": "c",
				   "retroQuestion": "q", "evidence": [{"id": "EXP-987655"}]}, {}, {}]}"""); // 3개: 구조 실패, 근거도 검사
		long doomed = insertExperience(tester);
		jdbc.update("INSERT INTO experience_competency (experience_id, competency_id, level) VALUES (?, 1, 2)", doomed);
		long hidden = newSnapshot();
		job("BRIEFING", hidden, briefing("EXP-" + doomed));
		jdbc.update("DELETE FROM experience_competency WHERE experience_id = ?", doomed);
		jdbc.update("DELETE FROM experience WHERE id = ?", doomed); // 근거가 지워져 이 분석의 결과는 숨겨진다
		sqlSession.clearCache();

		AiOutputAudit.Report report = new AiOutputAudit(jdbc, aiJobService).run();

		assertThat(report.jobs().get("BRIEFING")).containsExactly(5, 1);
		assertThat(report.jobs().get("EXPERIMENT")).containsExactly(3, 0);
		assertThat(report.jobs().get("RETRO")).containsExactly(1, 0);
		assertThat(report.checks().get(AiOutputAudit.FIELDS).total()).isEqualTo(9);
		assertThat(report.checks().get(AiOutputAudit.FIELDS).failures()).hasSize(3)
				.anySatisfy(f -> assertThat(f).contains("BRIEFING", "summary").doesNotContain("claims"))
				.anySatisfy(f -> assertThat(f).contains("RETRO", "nextActions"));
		assertThat(report.checks().get(AiOutputAudit.OWNERSHIP).failures()).hasSize(1).first().asString()
				.contains("EXP-" + theirs, "OTHER_OWNER");
		assertThat(report.checks().get(AiOutputAudit.REEXPOSED).failures()).hasSize(2)
				.anySatisfy(f -> assertThat(f).contains("EXP-987654"))
				.anySatisfy(f -> assertThat(f).contains("EXP-987655")); // 잘못된 목록 안의 근거도 검사한다
		assertThat(report.checks().get(AiOutputAudit.PROPOSAL).total()).isEqualTo(3);
		assertThat(report.checks().get(AiOutputAudit.PROPOSAL).failures()).hasSize(2)
				.anySatisfy(f -> assertThat(f).contains("criterion", "합 80분 > 60분"))
				.anySatisfy(f -> assertThat(f).contains("제안 3개"));
		assertThat(report.markdown()).contains("| 삭제 근거 재노출 | 7 | 5 | 2 |").doesNotContain("회원");
	}

	@Test
	void 직무_비교는_근거가_결과의_그_직무에_딸려_있는지와_빠진_칸을_잡는다() {
		long r1 = role("감사A");
		long r2 = role("감사B");
		long n1 = ncs(r1);
		long n2 = ncs(r2);
		long b1 = baseline(r1);
		long b2 = baseline(r2);
		long q1 = requirement(r1);
		long q2 = requirement(r2);
		String ok = compare(r1, r2, "NCS-" + n1, "NCS-" + n2, "REQ-" + q1, "REQ-" + q2, b1, b2);
		job("JOB_COMPARE", null, ok);
		job("JOB_COMPARE", null, compare(r1, r2, "NCS-" + n2, "NCS-" + n2, "REQ-" + q1, "REQ-" + q2, b1, b2)); // a 가 b 의 능력단위
		job("JOB_COMPARE", null, compare(r1, r2, "NCS-" + n1, "NCS-" + n2, "REQ-" + q1, "REQ-987654", b1, b2)); // 지워진 REQ
		job("JOB_COMPARE", null, ok.replace("\"a\":[\"BASE-" + b1 + "\"],\"b\"", "\"a\":[\"BASE-" + b2 + "\"],\"b\"")); // 기준선 a 에 b 의 BASE
		job("JOB_COMPARE", null, ok.replaceAll("\"evidence\":\\{.*\\}\\}", "\"evidence\":{}}")); // 근거 원문 맵이 비었다
		job("JOB_COMPARE", null, "{\"jobRoles\":[],\"items\":[{\"aspect\":\"WORK\"}],\"baseline\":{}}"); // 칸 빠짐
		sqlSession.clearCache();

		AiOutputAudit.Report report = new AiOutputAudit(jdbc, aiJobService).run();

		assertThat(report.jobs().get("JOB_COMPARE")).containsExactly(6, 0);
		assertThat(report.checks().get(AiOutputAudit.FIELDS).total()).isEqualTo(6);
		assertThat(report.checks().get(AiOutputAudit.FIELDS).failures()).hasSize(2)
				.anySatisfy(f -> assertThat(f).contains("items(1)", "jobRoles"))
				.anySatisfy(f -> assertThat(f).contains("evidence[NCS-" + n1 + "]"));
		assertThat(report.checks().get(AiOutputAudit.OWNERSHIP).failures()).hasSize(2)
				.anySatisfy(f -> assertThat(f).contains("NCS-" + n2, "WRONG_ROLE", " a "))
				.anySatisfy(f -> assertThat(f).contains("BASE-" + b2, "WRONG_ROLE", " a "));
		assertThat(report.checks().get(AiOutputAudit.REEXPOSED).failures()).hasSize(1).first().asString()
				.contains("REQ-987654");
		assertThat(report.markdown()).contains("JOB_COMPARE");
	}

	/** 직무 비교 결과 한 건(계약 모양). 근거 원문 맵에는 쓴 id 를 모두 넣는다. */
	String compare(long r1, long r2, String a1, String b1, String a3, String b3, long base1, long base2) {
		String evidence = java.util.stream.Stream.of(a1, b1, a3, b3, "BASE-" + base1, "BASE-" + base2).distinct()
				.map(id -> "\"" + id + "\":{\"type\":\"" + id.substring(0, id.indexOf('-')) + "\",\"title\":\"t\",\"text\":\"x\"}")
				.collect(java.util.stream.Collectors.joining(","));
		return """
				{"jobRoles":[{"key":"a","id":%d,"name":"A"},{"key":"b","id":%d,"name":"B"}],
				 "summary":"s",
				 "items":[{"aspect":"WORK","label":"하는 일","a":{"text":"t","evidenceIds":["%s"]},"b":{"text":"t","evidenceIds":["%s"]}},
				  {"aspect":"COMPETENCY","label":"필요한 역량","a":{"text":"t","evidenceIds":["BASE-%d"]},"b":{"text":"t","evidenceIds":["BASE-%d"]}},
				  {"aspect":"POSTING","label":"공고가 요구하는 것","a":{"text":"t","evidenceIds":["%s"]},"b":{"text":"t","evidenceIds":["%s"]}}],
				 "uncertainties":[],
				 "baseline":{"label":"신입 기준선","a":["BASE-%d"],"b":["BASE-%d"]},
				 "evidence":{%s}}""".formatted(r1, r2, a1, b1, base1, base2, a3, b3, base1, base2, evidence);
	}

	long role(String name) {
		jdbc.update("INSERT INTO job_role (name, baseline_type) VALUES (?, 'NCS')", name + System.nanoTime());
		return jdbc.queryForObject("SELECT MAX(id) FROM job_role", Long.class);
	}

	long ncs(long roleId) {
		jdbc.update("INSERT INTO ncs_unit (ncs_code, sub_class_name, unit_name, definition, version, base_date)"
				+ " VALUES (?, '분류', '단위', '정의', 'v1', CURRENT_DATE)", "NC" + System.nanoTime());
		long ncsId = jdbc.queryForObject("SELECT MAX(id) FROM ncs_unit", Long.class);
		jdbc.update("INSERT INTO competency (ncs_unit_id, display_name, dictionary_version) VALUES (?, '역량', 'v1')", ncsId);
		jdbc.update("INSERT INTO role_competency (job_role_id, competency_id) VALUES (?, (SELECT MAX(id) FROM competency))",
				roleId);
		return ncsId;
	}

	long baseline(long roleId) {
		jdbc.update("INSERT INTO baseline_job_ability (job_role_id, occupation_name, unit_name, element_name,"
				+ " baseline_type, source, base_date) VALUES (?, '직업', '단위', '요소', 'NCS', '테스트', CURRENT_DATE)", roleId);
		return jdbc.queryForObject("SELECT MAX(id) FROM baseline_job_ability", Long.class);
	}

	long requirement(long roleId) {
		jdbc.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body)"
				+ " VALUES ('MANUAL', '테스트 공고', '테스트', ?, 'ANY', '본문')", roleId);
		long posting = jdbc.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
		jdbc.update("INSERT INTO posting_requirement (posting_id, competency_id, requirement_type, quote, extracted_by,"
				+ " review_status) VALUES (?, 1, 'REQUIRED', '문장', 'AI', 'APPROVED')", posting);
		return jdbc.queryForObject("SELECT MAX(id) FROM posting_requirement", Long.class);
	}

	String briefing(String evidenceId) {
		return "{\"summary\":\"s\",\"claims\":[{\"text\":\"t\",\"evidenceIds\":[\"" + evidenceId
				+ "\"]}],\"promptVersion\":\"briefing-v1\"}";
	}

	void job(String feature, Long snapshotId, String body) {
		jdbc.update("INSERT INTO ai_job (owner_id, snapshot_id, feature, status, idempotency_key)"
				+ " VALUES (?, ?, ?, 'SUCCEEDED', ?)", tester, snapshotId, feature, "audit-" + keys++);
		long id = jdbc.queryForObject("SELECT MAX(id) FROM ai_job", Long.class);
		jdbc.update("INSERT INTO ai_result (ai_job_id, body, validated) VALUES (?, ?, TRUE)", id, body);
	}

	long newSnapshot() {
		try {
			return objectMapper.readTree(mockMvc.perform(post("/api/analyses").with(this::realCsrf)
					.contentType(MediaType.APPLICATION_JSON)
					.content("{\"periodStart\":\"2026-11-01\",\"periodEnd\":\"2026-11-14\"}"))
					.andReturn().getResponse().getContentAsString()).get("id").asLong();
		} catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	long insertUser(String loginId) {
		jdbc.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES (?, 'x', ?, ?)", loginId,
				loginId, loginId);
		return jdbc.queryForObject("SELECT id FROM users WHERE login_id = ?", Long.class, loginId);
	}

	long insertExperience(long userId) {
		jdbc.update("INSERT INTO experience (user_id, done_date, type, task) VALUES (?, '2026-11-02', 'PROJECT',"
				+ " '회원 API')", userId);
		return jdbc.queryForObject("SELECT MAX(id) FROM experience", Long.class);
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

}
