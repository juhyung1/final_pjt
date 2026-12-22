package com.ssafy.jobslab.domain.posting;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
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
 * WT-07: 관심 공고 취소와 운영자의 마감일 입력이 겹쳐도 지운 관심 공고에 자동 일정이 남지 않는다(실제로 커밋되는 트랜잭션 둘,
 * ScheduleConcurrencyTest 와 같은 방식). 운영자 수정이 저장한 회원의 users 행을 잠그지 않으면 커밋 전 취소를 못 보고 일정을 만든다.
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
}
