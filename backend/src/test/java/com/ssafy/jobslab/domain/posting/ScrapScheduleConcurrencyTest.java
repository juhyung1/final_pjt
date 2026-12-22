package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.posting.service.AdminPostingService;
import com.ssafy.jobslab.domain.schedule.service.ScheduleService;

/**
 * WT-07: 운영자의 공고 수정과 회원의 저장·취소, 추출 요청이 겹칠 때(실제로 커밋되는 트랜잭션, ScheduleConcurrencyTest 와 같은 방식).
 * 지운 관심 공고에 자동 일정이 남지 않아야 하고, 공고 수정은 공고 행을 쥔 채 회원 행을 기다리지 않아야 한다(교착).
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ScrapScheduleConcurrencyTest {

    @Autowired JdbcTemplate db;
    @Autowired AdminPostingService postings;
    @Autowired ScheduleService schedules;
    @Autowired AnalysisInputLock userLock;
    @Autowired TransactionTemplate tx;

    @Test void 커밋_전인_관심_공고_취소를_기다린_뒤_남은_저장에만_일정을_만든다() throws Exception {
        String key = "scrap-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,'x','n','n')", key);
        long member = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, key);
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,body,source_url) VALUES ('TEST',?,'회사',1,'ANY','본문','https://example.com/jobs/1')", key);
        long posting = db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, key);
        db.update("INSERT INTO scrap (user_id,posting_id,title_snapshot,company_snapshot) VALUES (?,?,?,'회사')", member, posting, key);

        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            // ScrapController.delete 와 같은 순서: 회원 잠금 → 관심 공고 삭제 → 자동 일정 삭제. 커밋하지 않고 멈춘다.
            Future<?> unscrap = executor.submit(() -> tx.executeWithoutResult(s -> {
                userLock.lock(member);
                db.update("DELETE FROM scrap WHERE user_id=? AND posting_id=?", member, posting);
                schedules.removeScrapDeadline(member, posting);
                ready.countDown();
                try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
                catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
            }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> edit = executor.submit(() -> postings.update(posting, Map.of("alwaysOpen", false, "expiresAt", "2099-05-01")));
            assertThatThrownBy(() -> edit.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
            release.countDown();
            unscrap.get(5, TimeUnit.SECONDS);
            edit.get(5, TimeUnit.SECONDS);
            assertThat(db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", Integer.class, member)).isZero();
        } finally {
            release.countDown();
            executor.shutdownNow();
        }
    }

    long member() {
        String key = "scrap-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,'x','n','n')", key);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, key);
    }

    long posting(String expiresAt) {
        String title = "scrap-race-" + UUID.randomUUID();
        db.update("INSERT INTO job_posting (provider,title,company,job_role_id,career_condition,expires_at,body,source_url) VALUES ('TEST',?,'회사',1,'ANY',?,'본문','https://example.com/jobs/1')", title, expiresAt);
        return db.queryForObject("SELECT id FROM job_posting WHERE title=?", Long.class, title);
    }

    void save(long member, long posting) {
        db.update("INSERT INTO scrap (user_id,posting_id,title_snapshot,company_snapshot) VALUES (?,?,'t','회사')", member, posting);
    }

    int schedulesOf(long member) {
        return db.queryForObject("SELECT COUNT(*) FROM user_schedule WHERE user_id=?", Integer.class, member);
    }

    void lockPosting(long posting) {
        db.queryForList("SELECT id FROM job_posting WHERE id=? FOR UPDATE", Long.class, posting);
    }

    /** 트랜잭션을 열어 first 를 하고 ready 를 연 뒤, go 가 열리면 then 을 하고 커밋한다. */
    Future<?> holdOpen(ExecutorService executor, CountDownLatch ready, CountDownLatch go, Runnable first, Runnable then) {
        return executor.submit(() -> tx.executeWithoutResult(s -> {
            first.run();
            ready.countDown();
            try { if (!go.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
            catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
            then.run();
        }));
    }

    void assertBlocked(Future<?> future) {
        assertThatThrownBy(() -> future.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
    }

    @Test void 수정_중에_새로_저장한_회원이_바로_취소해도_일정이_남지_않는다() throws Exception {
        // 공고 잠금을 쥔 채 저장 행을 넣는 상황은 H2 에서만 만들 수 있다(MySQL 은 FK 검사가 공고 잠금을 기다린다).
        assumeTrue(((String) db.execute((java.sql.Connection c) -> c.getMetaData().getDatabaseProductName())).startsWith("H2"));
        long early = member();
        long late = member();
        long posting = posting(null);
        save(early, posting);
        var executor = Executors.newFixedThreadPool(3);
        var held = new CountDownLatch(1);
        var releasePosting = new CountDownLatch(1);
        var deleted = new CountDownLatch(1);
        var commitUnscrap = new CountDownLatch(1);
        try {
            Future<?> holder = holdOpen(executor, held, releasePosting, () -> lockPosting(posting), () -> { });
            assertThat(held.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> edit = executor.submit(() -> postings.update(posting, Map.of("alwaysOpen", false, "expiresAt", "2099-05-01")));
            assertBlocked(edit);
            // 수정이 시작된 뒤에 저장하고, 곧바로 취소한다(커밋 전에 멈춘다)
            save(late, posting);
            Future<?> unscrap = holdOpen(executor, deleted, commitUnscrap, () -> {
                userLock.lock(late);
                db.update("DELETE FROM scrap WHERE user_id=? AND posting_id=?", late, posting);
                schedules.removeScrapDeadline(late, posting);
            }, () -> { });
            assertThat(deleted.await(5, TimeUnit.SECONDS)).isTrue();
            releasePosting.countDown();
            holder.get(5, TimeUnit.SECONDS);
            try { edit.get(500, TimeUnit.MILLISECONDS); } catch (TimeoutException waitingForUnscrap) { /* 취소를 기다리는 중 */ }
            commitUnscrap.countDown();
            unscrap.get(5, TimeUnit.SECONDS);
            edit.get(5, TimeUnit.SECONDS);
            assertThat(schedulesOf(late)).isZero();
            assertThat(schedulesOf(early)).isEqualTo(1);
        } finally {
            releasePosting.countDown();
            commitUnscrap.countDown();
            executor.shutdownNow();
        }
    }

    @Test void 공고를_잠근_뒤_운영자_행을_잠그는_작업과_겹쳐도_교착하지_않는다() throws Exception {
        long admin = member();
        long posting = posting("2099-12-31");
        save(admin, posting);
        var executor = Executors.newFixedThreadPool(2);
        var held = new CountDownLatch(1);
        var go = new CountDownLatch(1);
        try {
            Future<?> other = holdOpen(executor, held, go, () -> lockPosting(posting), () -> userLock.lock(admin));
            assertThat(held.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> edit = executor.submit(() -> postings.update(posting, Map.of("title", "바꾼 제목")));
            assertBlocked(edit);
            go.countDown();
            other.get(5, TimeUnit.SECONDS);
            edit.get(5, TimeUnit.SECONDS);
        } finally {
            go.countDown();
            executor.shutdownNow();
        }
    }

    @Test void 일정과_무관한_수정은_저장한_회원을_기다리지_않는다() throws Exception {
        long saver = member();
        long posting = posting("2099-12-31");
        save(saver, posting);
        var executor = Executors.newFixedThreadPool(2);
        var held = new CountDownLatch(1);
        var go = new CountDownLatch(1);
        try {
            Future<?> holder = holdOpen(executor, held, go, () -> userLock.lock(saver), () -> { });
            assertThat(held.await(5, TimeUnit.SECONDS)).isTrue();
            executor.submit(() -> postings.update(posting, Map.of("careerCondition", "NEWCOMER"))).get(1, TimeUnit.SECONDS);
            go.countDown();
            holder.get(5, TimeUnit.SECONDS);
        } finally {
            go.countDown();
            executor.shutdownNow();
        }
    }
}
