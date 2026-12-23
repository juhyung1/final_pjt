package com.ssafy.jobslab.domain.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 운영자 대시보드 API: 권한, 고정 데이터 집계, 데이터가 없을 때의 0. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AdminDashboardApiTest {

	@Autowired MockMvc mvc;
	@Autowired JdbcTemplate db;
	@Autowired ObjectMapper json;

	JsonNode fetch() throws Exception {
		String body = mvc.perform(get("/api/admin/dashboard").with(user("ops").roles("ADMIN")))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		return json.readTree(body);
	}

	@Test
	void 비로그인은_401_일반회원과_멘토는_403_운영자는_200() throws Exception {
		mvc.perform(get("/api/admin/dashboard").with(anonymous())).andExpect(status().isUnauthorized());
		for (String r : new String[] { "USER", "MENTOR" }) {
			mvc.perform(get("/api/admin/dashboard").with(user("member").roles(r))).andExpect(status().isForbidden())
					.andExpect(jsonPath("$.code").value("FORBIDDEN"));
		}
		mvc.perform(get("/api/admin/dashboard").with(user("ops").roles("ADMIN"))).andExpect(status().isOk());
	}

	@Test
	void AI_기록이_없으면_0이고_오류율은_나누기_없이_0이다() throws Exception {
		db.update("DELETE FROM ai_call_log");
		JsonNode ai = fetch().get("aiToday");
		assertThat(ai.get("calls").asLong()).isZero();
		assertThat(ai.get("totalTokens").asLong()).isZero();
		assertThat(ai.get("errors").asLong()).isZero();
		assertThat(ai.get("errorRate").asDouble()).isZero();
		assertThat(ai.get("avgLatencyMs").isNull()).isTrue();
		JsonNode days = fetch().get("dailyCalls");
		assertThat(days).hasSize(7);
		days.forEach(d -> assertThat(d.get("calls").asLong()).isZero());
	}

	@Test
	void 처리할_일은_추출_실패와_추출_전과_요약_없는_공고를_센다() throws Exception {
		long failed = countPostings("FAILED");
		long waiting = countPostings("NONE");
		long noSummary = db.queryForObject(
				"SELECT COUNT(*) FROM job_posting WHERE body IS NOT NULL AND TRIM(body) <> '' AND ai_summary IS NULL", Long.class);
		db.update("INSERT INTO users (login_id, password_hash, name, nickname) VALUES ('todo-a','x','가','할닉')");
		long owner = db.queryForObject("SELECT id FROM users WHERE login_id='todo-a'", Long.class);
		long retried = posting("다시 해서 성공", "NONE");
		extract(owner, retried, "FAILED", "todo-1");
		extract(owner, retried, "SUCCEEDED", "todo-2");
		extract(owner, posting("실패", "NONE"), "FAILED", "todo-3");
		posting("추출 전", "NONE");
		posting("평가용은 추출하지 않음", "EVAL");

		JsonNode todo = fetch().get("todo");
		assertThat(todo.get("failedExtracts").asLong() - failed).isEqualTo(1);
		assertThat(todo.get("waitingExtracts").asLong() - waiting).isEqualTo(1);
		assertThat(todo.get("missingSummaries").asLong() - noSummary).isEqualTo(4);
		// 화면의 링크가 여는 공고 목록과 건수가 같다.
		assertThat(countPostings("FAILED")).isEqualTo(todo.get("failedExtracts").asLong());
		assertThat(countPostings("NONE")).isEqualTo(todo.get("waitingExtracts").asLong());
	}

	private long countPostings(String extractStatus) throws Exception {
		String body = mvc.perform(get("/api/admin/postings").param("extractStatus", extractStatus).with(user("ops").roles("ADMIN")))
				.andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
		return json.readTree(body).get("totalElements").asLong();
	}

	private long posting(String title, String evalSplit) {
		db.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body, eval_split) VALUES ('MANUAL',?,'할일회사',1,'ANY','본문',?)",
				title, evalSplit);
		return db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
	}

	private void extract(long owner, long postingId, String status, String key) {
		db.update("INSERT INTO ai_job (owner_id, posting_id, feature, status, idempotency_key) VALUES (?,?,'EXTRACT',?,?)",
				owner, postingId, status, key);
	}

	@Test
	void 고정_데이터를_넣으면_집계값이_맞다() throws Exception {
		db.update("DELETE FROM ai_call_log");
		// MyBatis 는 한 트랜잭션 안에서 같은 쿼리를 캐시하므로 기준값은 API 가 아니라 JDBC 로 읽는다(운영에서는 요청마다 세션이 새로 열려 해당 없음).
		long usersBefore = db.queryForObject("SELECT COUNT(*) FROM users WHERE status='ACTIVE'", Long.class);
		LocalDate day = LocalDate.now(ZoneId.of("Asia/Seoul"));
		long newBefore = db.queryForObject("SELECT COUNT(*) FROM users WHERE status='ACTIVE' AND created_at >= ?",
				Long.class, day.atStartOfDay());
		long activeBefore = db.queryForObject("SELECT COUNT(DISTINCT owner_id) FROM ai_job WHERE created_at >= ?",
				Long.class, day.atStartOfDay());
		LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
		LocalDateTime now = today.atStartOfDay().plusHours(1);
		LocalDateTime yesterday = today.minusDays(1).atStartOfDay().plusHours(1);
		LocalDateTime old = today.minusDays(10).atStartOfDay().plusHours(1);

		db.update("INSERT INTO users (login_id, password_hash, name, nickname, created_at) VALUES "
				+ "('dash-a','x','가','가닉',?),('dash-b','x','나','나닉',?)", now, old);
		long a = db.queryForObject("SELECT id FROM users WHERE login_id='dash-a'", Long.class);
		long b = db.queryForObject("SELECT id FROM users WHERE login_id='dash-b'", Long.class);
		db.update("INSERT INTO ai_job (owner_id, feature, status, idempotency_key, created_at) VALUES "
				+ "(?,'COVER_LETTER','SUCCEEDED','dash-k1',?),(?,'COVER_LETTER','SUCCEEDED','dash-k2',?),"
				+ "(?,'COVER_LETTER','SUCCEEDED','dash-k3',?)", a, now, a, now, b, old);
		long job = db.queryForObject("SELECT id FROM ai_job WHERE idempotency_key='dash-k1'", Long.class);
		// 오늘 3건(오류 1건, 토큰 100+200, 지연 100·300), 어제 1건, 10일 전 1건(범위 밖).
		db.update("INSERT INTO ai_call_log (ai_job_id, token_usage, latency_ms, validation_error, created_at) VALUES "
				+ "(?,100,100,NULL,?),(?,200,300,NULL,?),(?,NULL,NULL,'AI_BUSY',?),(?,50,50,NULL,?),(?,999,999,NULL,?)",
				job, now, job, now, job, now, job, yesterday, job, old);

		JsonNode after = fetch();
		assertThat(after.get("totalUsers").asLong() - usersBefore).isEqualTo(2);
		assertThat(after.get("newUsersToday").asLong() - newBefore).isEqualTo(1);
		assertThat(after.get("activeUsersToday").asLong() - activeBefore).isEqualTo(1);
		JsonNode ai = after.get("aiToday");
		assertThat(ai.get("calls").asLong()).isEqualTo(3);
		assertThat(ai.get("totalTokens").asLong()).isEqualTo(300);
		assertThat(ai.get("errors").asLong()).isEqualTo(1);
		assertThat(ai.get("errorRate").asDouble()).isEqualTo(0.3333);
		assertThat(ai.get("avgLatencyMs").asLong()).isEqualTo(200);
		JsonNode days = after.get("dailyCalls");
		assertThat(days.get(6).get("date").asText()).isEqualTo(today.toString());
		assertThat(days.get(6).get("calls").asLong()).isEqualTo(3);
		assertThat(days.get(5).get("calls").asLong()).isEqualTo(1);
		assertThat(days.get(0).get("calls").asLong()).isZero();
		JsonNode todo = after.get("todo");
		assertThat(todo.get("pendingReviews").asLong()).isEqualTo(db.queryForObject(
				"SELECT COUNT(*) FROM posting_requirement WHERE review_status='PENDING'", Long.class));
		// 개인정보·본문 칸이 응답에 없다.
		assertThat(after.toString()).doesNotContain("dash-a", "가닉", "password");
	}

}
