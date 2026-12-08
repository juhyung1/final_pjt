package com.ssafy.jobslab.domain.github;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.auth.WithdrawalService;
import com.ssafy.jobslab.domain.experience.ExperienceService;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.AddRequest;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkItem;
import com.ssafy.jobslab.domain.github.service.GithubLinkService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실제로 커밋되는 트랜잭션 둘을 겹쳐 링크 붙이기·떼기와 탈퇴·경험 삭제, 같은 사람의 동시 붙이기를 확인한다 (ShareConcurrencyTest 와 같은 방식).
 * 한쪽 트랜잭션을 커밋 직전에 멈춰 두고 다른 쪽이 "users 행 잠금에서 기다리는지"와 "기다린 뒤 어떻게 끝나는지"를 본다.
 * 잠금이 없으면 기다리지 않고 지워지는 회원·경험에 링크를 붙이거나(FK 오류·되살아남), 10개 한도와 중복 검사가 어긋난다.
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GithubLinkConcurrencyTest {

    @Autowired JdbcTemplate db;
    @Autowired GithubLinkService links;
    @Autowired ExperienceService experiences;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "link-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long experienceOf(long owner) {
        return experiences.create(owner, new ExperienceService.Request(LocalDate.now(ZoneId.of("Asia/Seoul")), "SELF", "link race",
                null, List.of(new ExperienceService.TagInput(1L, 1))));
    }

    AddRequest url(String path) { return new AddRequest("https://github.com/octo/" + path); }

    int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    /** 트랜잭션을 열어 work 를 하고, ready 를 연 뒤 release 가 열릴 때까지 커밋하지 않고 멈춘다. */
    Future<?> holdOpen(ExecutorService executor, CountDownLatch ready, CountDownLatch release, Runnable work) {
        return executor.submit(() -> tx.executeWithoutResult(s -> {
            work.run();
            ready.countDown();
            try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
            catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
        }));
    }

    void assertBlocked(Future<?> future) {
        assertThatThrownBy(() -> future.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);
    }

    void assertApiError(Future<?> future, HttpStatus status, String code) {
        assertThatThrownBy(() -> future.get(5, TimeUnit.SECONDS)).isInstanceOf(ExecutionException.class).cause()
                .isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(status); assertThat(e.getCode()).isEqualTo(code); });
    }

    @Test void 탈퇴_처리_중인_회원의_링크_붙이기는_탈퇴가_끝난_뒤_401로_실패하고_행이_남지_않는다() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 인증(잠금 없는 읽기)은 ACTIVE 를 본다. 이후 users 행 잠금에서 기다려야 한다.
            Future<?> add = executor.submit(() -> links.add(owner, experience, url("hello")));
            assertBlocked(add);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(add, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=? OR experience_id=?", owner, experience)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 경험을_지우는_중이면_링크_붙이기는_삭제가_끝난_뒤_404로_실패하고_링크가_되살아나지_않는다() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        links.add(owner, experience, url("first"));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> delete = holdOpen(executor, ready, release, () -> experiences.delete(owner, experience));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> add = executor.submit(() -> links.add(owner, experience, url("hello")));
            assertBlocked(add);
            release.countDown();
            delete.get(5, TimeUnit.SECONDS);
            assertApiError(add, HttpStatus.NOT_FOUND, "EXPERIENCE_NOT_FOUND");
            assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE experience_id=?", experience)).isZero();
            assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", experience)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 경험을_지우는_중이면_링크_떼기도_기다렸다가_404가_된다() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        long link = links.add(owner, experience, url("hello")).id();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> delete = holdOpen(executor, ready, release, () -> experiences.delete(owner, experience));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> remove = executor.submit(() -> links.remove(owner, link));
            assertBlocked(remove);
            release.countDown();
            delete.get(5, TimeUnit.SECONDS);
            assertApiError(remove, HttpStatus.NOT_FOUND, "GITHUB_LINK_NOT_FOUND");
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_회원의_링크_떼기는_탈퇴가_끝난_뒤_401로_실패한다() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        long link = links.add(owner, experience, url("hello")).id();
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> remove = executor.submit(() -> links.remove(owner, link));
            assertBlocked(remove);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(remove, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=?", owner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 같은_경험에_동시에_열두_개를_붙여도_열_개까지이고_나머지는_409_LINK_LIMIT() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        int attempts = 12;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<GithubLinkItem>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                String path = "repo" + i;
                futures.add(executor.submit(() -> { start.await(); return links.add(owner, experience, url(path)); }));
            }
            start.countDown();
            int succeeded = 0, limited = 0;
            for (Future<GithubLinkItem> f : futures) {
                try { f.get(10, TimeUnit.SECONDS); succeeded++; }
                catch (ExecutionException ex) {
                    assertThat(ex.getCause()).isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT); assertThat(e.getCode()).isEqualTo("LINK_LIMIT"); });
                    limited++;
                }
            }
            assertThat(succeeded).isEqualTo(10);
            assertThat(limited).isEqualTo(2);
            assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE experience_id=?", experience)).isEqualTo(10);
        } finally { executor.shutdownNow(); }
    }

    @Test void 같은_주소를_동시에_붙이면_한_번만_붙고_나머지는_409_ALREADY_LINKED() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        int attempts = 6;
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(attempts);
        try {
            List<Future<GithubLinkItem>> futures = new ArrayList<>();
            for (int i = 0; i < attempts; i++) {
                // 모양을 달리해도 같은 링크다(정규화·대소문자 무시)
                AddRequest request = new AddRequest(i % 2 == 0 ? "https://github.com/octo/Hello" : "https://github.com/octo/hello.git/");
                futures.add(executor.submit(() -> { start.await(); return links.add(owner, experience, request); }));
            }
            start.countDown();
            int succeeded = 0, duplicated = 0;
            for (Future<GithubLinkItem> f : futures) {
                try { f.get(10, TimeUnit.SECONDS); succeeded++; }
                catch (ExecutionException ex) {
                    assertThat(ex.getCause()).isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT); assertThat(e.getCode()).isEqualTo("ALREADY_LINKED"); });
                    duplicated++;
                }
            }
            assertThat(succeeded).isEqualTo(1);
            assertThat(duplicated).isEqualTo(attempts - 1);
            assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE experience_id=?", experience)).isEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    @Test void 링크_붙이기가_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_오류_없이_끝나고_링크가_남지_않는다() throws Exception {
        long owner = user();
        long experience = experienceOf(owner);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> add = holdOpen(executor, ready, release, () -> links.add(owner, experience, url("before-withdrawal")));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal); // 붙이기가 users 행을 잠가 두었다
            release.countDown();
            add.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS); // 새 evidence_link 행 때문에 FK 오류가 나면 여기서 실패한다
            assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=? OR experience_id=?", owner, experience)).isZero();
            assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", experience)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

}
