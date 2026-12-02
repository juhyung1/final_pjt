package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import com.ssafy.jobslab.domain.ai.service.AiJobRunner;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.global.error.ApiException;

@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ExtractConcurrencyTest {
	@Autowired JdbcTemplate db;
	@Autowired AiJobService jobs;
	@MockitoBean AiJobRunner runner;
	long first, second, posting;

	@BeforeEach void setup() {
		String suffix = UUID.randomUUID().toString();
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','admin','admin')", "a-" + suffix);
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','admin','admin')", "b-" + suffix);
		first = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, "a-" + suffix);
		second = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, "b-" + suffix);
		db.update("INSERT INTO job_posting(provider,title,company,job_role_id,career_condition,body) VALUES ('MANUAL',?,'company',1,'ANY','body')", suffix);
		posting = db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, suffix);
	}

	@AfterEach void cleanup() {
		if (posting != 0) {
			db.update("DELETE FROM ai_job WHERE posting_id=?", posting);
			db.update("DELETE FROM job_posting WHERE id=?", posting);
		}
		if (first != 0) db.update("DELETE FROM users WHERE id=?", first);
		if (second != 0) db.update("DELETE FROM users WHERE id=?", second);
	}

	@Test void 다른_관리자의_동시_요청은_한_작업만_생긴다() throws Exception {
		var pool = Executors.newFixedThreadPool(2);
		var start = new CountDownLatch(1);
		try {
			var a = pool.submit(() -> request(start, first, "a"));
			var b = pool.submit(() -> request(start, second, "b"));
			start.countDown();
			assertThat(java.util.List.of(a.get(10, TimeUnit.SECONDS), b.get(10, TimeUnit.SECONDS)))
					.containsExactlyInAnyOrder("accepted", "EXTRACT_IN_PROGRESS");
			assertThat(db.queryForObject("SELECT COUNT(*) FROM ai_job WHERE posting_id=?", Integer.class, posting)).isEqualTo(1);
		} finally { pool.shutdownNow(); }
	}

	private String request(CountDownLatch start, long user, String key) throws Exception {
		start.await();
		try { jobs.createExtract(user, posting, key); return "accepted"; }
		catch (ApiException e) { return e.getCode(); }
	}

	@Test void 같은_키는_재생하고_더_오래된_실패는_재시도하지_않는다() {
		long old = jobs.createExtract(first, posting, "same").id();
		assertThat(jobs.createExtract(first, posting, "same").id()).isEqualTo(old);
		db.update("UPDATE ai_job SET status='FAILED' WHERE id=?", old);
		long newer = jobs.createExtract(second, posting, "new").id();
		assertThatThrownBy(() -> jobs.retry(first, old)).isInstanceOfSatisfying(ApiException.class,
				e -> assertThat(e.getCode()).isEqualTo("EXTRACT_IN_PROGRESS"));
		db.update("UPDATE ai_job SET status='SUCCEEDED' WHERE id=?", newer);
		assertThatThrownBy(() -> jobs.retry(first, old)).isInstanceOfSatisfying(ApiException.class,
				e -> assertThat(e.getCode()).isEqualTo("EXTRACT_SUPERSEDED"));
	}
}
