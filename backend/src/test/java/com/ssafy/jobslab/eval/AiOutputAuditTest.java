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

	String briefing(String evidenceId) {
		return "{\"summary\":\"s\",\"claims\":[{\"text\":\"t\",\"evidenceIds\":[\"" + evidenceId
				+ "\"]}],\"promptVersion\":\"briefing-v1\"}";
	}

	void job(String feature, long snapshotId, String body) {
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
