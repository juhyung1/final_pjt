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
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.ai.service.AiJobRunner;
import com.ssafy.jobslab.domain.ai.service.AiJobService;
import com.ssafy.jobslab.global.error.ApiException;

@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ExtractConcurrencyTest {
	@Autowired JdbcTemplate db;
	@Autowired AiJobService jobs;
	@Autowired TransactionTemplate tx;
	@MockitoBean AiJobRunner runner;
	long first, second, posting, other;

	@BeforeEach void setup() {
		String suffix = UUID.randomUUID().toString();
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','admin','admin')", "a-" + suffix);
		db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','admin','admin')", "b-" + suffix);
		first = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, "a-" + suffix);
		second = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, "b-" + suffix);
		db.update("INSERT INTO job_posting(provider,title,company,job_role_id,career_condition,body) VALUES ('MANUAL',?,'company',1,'ANY','body')", suffix);
		posting = db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, suffix);
		db.update("INSERT INTO job_posting(provider,title,company,job_role_id,career_condition,body) VALUES ('MANUAL',?,'company',1,'ANY','body')", "o-" + suffix);
		other = db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, "o-" + suffix);
	}

	@AfterEach void cleanup() {
		for (long id : new long[] { posting, other }) {
			if (id == 0) continue;
			db.update("DELETE FROM ai_job WHERE posting_id=?", id);
			db.update("DELETE FROM job_posting WHERE id=?", id);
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

	// 실제 MySQL(REPEATABLE READ)에서는 두 요청이 같은 간격을 잠가 교착(1213)했다. H2 는 간격 잠금이 없어 재현하지 못하므로 결과만 고정한다.
	@Test void 다른_공고의_동시_추출은_둘_다_만들어진다() throws Exception {
		var pool = Executors.newFixedThreadPool(2);
		var start = new CountDownLatch(1);
		try {
			var a = pool.submit(() -> request(start, first, posting, "a"));
			var b = pool.submit(() -> request(start, second, other, "b"));
			start.countDown();
			assertThat(java.util.List.of(a.get(10, TimeUnit.SECONDS), b.get(10, TimeUnit.SECONDS)))
					.containsExactly("accepted", "accepted");
		} finally { pool.shutdownNow(); }
	}

	// 키 조회에 간격 잠금이 없어도 같은 키는 idempotency_key 유일 인덱스가 막는다.
	@Test void 같은_키를_다른_공고에_동시에_쓰면_하나만_만들어진다() throws Exception {
		var pool = Executors.newFixedThreadPool(2);
		var start = new CountDownLatch(1);
		try {
			var a = pool.submit(() -> request(start, first, posting, "same"));
			var b = pool.submit(() -> request(start, first, other, "same"));
			start.countDown();
			assertThat(java.util.List.of(a.get(10, TimeUnit.SECONDS), b.get(10, TimeUnit.SECONDS)))
					.containsExactlyInAnyOrder("accepted", "IDEMPOTENCY_KEY_REUSED");
			assertThat(db.queryForObject("SELECT COUNT(*) FROM ai_job WHERE posting_id IN (?,?)", Integer.class,
					posting, other)).isEqualTo(1);
		} finally { pool.shutdownNow(); }
	}

	private String request(CountDownLatch start, long user, String key) throws Exception {
		return request(start, user, posting, key);
	}

	private String request(CountDownLatch start, long user, long postingId, String key) throws Exception {
		start.await();
		try { jobs.createExtract(user, postingId, key); return "accepted"; }
		catch (ApiException e) { return e.getCode(); }
	}

	/** 앱의 다른 곳(저장·일정 갱신)은 users → 공고 순서로 잠근다. 추출이 공고를 쥔 채 운영자 행을 기다리면 서로 교착할 수 있다. */
	@Test void 추출_요청은_운영자_행을_기다리는_동안_공고를_잠그고_있지_않는다() throws Exception {
		var pool = Executors.newFixedThreadPool(2);
		var held = new CountDownLatch(1);
		var go = new CountDownLatch(1);
		try {
			var holder = pool.submit(() -> tx.executeWithoutResult(s -> {
				db.queryForList("SELECT id FROM users WHERE id=? FOR UPDATE", Long.class, first);
				held.countDown();
				try { go.await(5, TimeUnit.SECONDS); } catch (InterruptedException e) { throw new IllegalStateException(e); }
			}));
			assertThat(held.await(5, TimeUnit.SECONDS)).isTrue();
			var extract = pool.submit(() -> jobs.createExtract(first, posting, "order"));
			assertThatThrownBy(() -> extract.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(java.util.concurrent.TimeoutException.class);
			// 공고 행은 아직 비어 있어 바로 잠긴다
			tx.executeWithoutResult(s -> db.queryForList("SELECT id FROM job_posting WHERE id=? FOR UPDATE NOWAIT", Long.class, posting));
			go.countDown();
			holder.get(5, TimeUnit.SECONDS);
			extract.get(5, TimeUnit.SECONDS);
		} finally {
			go.countDown();
			pool.shutdownNow();
		}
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
