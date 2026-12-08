package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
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
import com.ssafy.jobslab.domain.team.service.FeedbackService;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 실제로 커밋되는 트랜잭션 두 개를 겹쳐 팀 합류·나가기·피드백의 경합을 재현한다 (FollowConcurrencyTest 와 같은 방식).
 * 한쪽 트랜잭션을 커밋 직전에 멈춰 두고 다른 쪽이 "잠금에서 기다리는지"와 "기다린 뒤 어떻게 끝나는지"를 본다.
 * 잠금이 없으면 기다리지 않거나, 기다린 뒤 FK 오류(500)로 끝난다.
 * 커밋된 행이 다른 테스트에 섞이지 않도록 끝나면 컨텍스트(H2 DB)를 버린다.
 */
@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class TeamConcurrencyTest {

    @Autowired JdbcTemplate db;
    @Autowired TeamService teams;
    @Autowired FeedbackService feedbacks;
    @Autowired ExperienceService experiences;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "team-race-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long experience(long owner) {
        return experiences.create(owner, new ExperienceService.Request(LocalDate.now(), "SELF", "team race", null, List.of(new ExperienceService.TagInput(1L, 1))));
    }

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

    long teamWithMembers(long creator, int members) {
        db.update("INSERT INTO team(name,invite_code,created_by) VALUES (?,?,?)", "race", UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase(), creator);
        long team = db.queryForObject("SELECT MAX(id) FROM team WHERE created_by=?", Long.class, creator);
        db.update("INSERT INTO team_member(team_id,user_id) VALUES (?,?)", team, creator);
        for (int i = 1; i < members; i++) db.update("INSERT INTO team_member(team_id,user_id) VALUES (?,?)", team, user());
        return team;
    }

    String codeOf(long team) { return db.queryForObject("SELECT invite_code FROM team WHERE id=?", String.class, team); }

    @Test void 같은_사람이_동시에_두_번_합류하면_한_번만_들어가고_나머지는_409_ALREADY_IN_TEAM() throws Exception {
        long creator = user(), joiner = user();
        long team = teamWithMembers(creator, 1);
        String code = codeOf(team);
        var start = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> first = executor.submit(() -> { start.await(); return teams.join(joiner, code); });
            Future<?> second = executor.submit(() -> { start.await(); return teams.join(joiner, code); });
            start.countDown();
            int succeeded = 0;
            for (Future<?> f : List.of(first, second)) {
                try { f.get(5, TimeUnit.SECONDS); succeeded++; }
                catch (ExecutionException ex) {
                    assertThat(ex.getCause()).isInstanceOfSatisfying(ApiException.class, e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT); assertThat(e.getCode()).isEqualTo("ALREADY_IN_TEAM"); });
                }
            }
            assertThat(succeeded).isEqualTo(1);
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", joiner)).isEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    @Test void 마지막_한_자리에_두_명이_동시에_합류하면_뒤의_합류는_기다렸다가_TEAM_FULL() throws Exception {
        long creator = user(), first = user(), second = user();
        long team = teamWithMembers(creator, 9);
        String code = codeOf(team);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            // 첫 합류를 커밋 직전에 멈춘다: 9명 + first = 10명(아직 커밋 전이라 두 번째 트랜잭션에는 안 보인다)
            Future<?> firstJoin = holdOpen(executor, ready, release, () -> teams.join(first, code));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> secondJoin = executor.submit(() -> teams.join(second, code));
            assertBlocked(secondJoin); // team 행 잠금을 기다린다. 잠금이 없으면 9명으로 보고 들어가 11명이 된다
            release.countDown();
            firstJoin.get(5, TimeUnit.SECONDS);
            assertApiError(secondJoin, HttpStatus.CONFLICT, "TEAM_FULL");
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE team_id=?", team)).isEqualTo(10);
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", second)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_요청자의_합류는_탈퇴가_끝난_뒤_401로_실패한다() throws Exception {
        long creator = user(), joiner = user();
        String code = codeOf(teamWithMembers(creator, 1));
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(joiner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            // 아직 커밋 전이라 인증(잠금 없는 읽기)은 ACTIVE 를 본다. 이후 users 행 잠금에서 기다려야 한다.
            Future<?> join = executor.submit(() -> teams.join(joiner, code));
            assertBlocked(join);
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(join, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", joiner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 마지막_팀원이_나가는_중의_합류는_기다렸다가_404_INVITE_CODE_NOT_FOUND이고_FK_오류가_아니다() throws Exception {
        long last = user(), joiner = user();
        long team = teamWithMembers(last, 1);
        String code = codeOf(team);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> leave = holdOpen(executor, ready, release, () -> teams.leave(last)); // 팀 삭제까지 마치고 커밋 직전
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> join = executor.submit(() -> teams.join(joiner, code));
            assertBlocked(join); // 지워지는 team 행을 FOR UPDATE 로 읽으려 기다린다
            release.countDown();
            leave.get(5, TimeUnit.SECONDS);
            assertApiError(join, HttpStatus.NOT_FOUND, "INVITE_CODE_NOT_FOUND");
            assertThat(count("SELECT COUNT(*) FROM team WHERE id=?", team)).isZero();
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", joiner)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 피드백_쓰기는_경험_삭제가_끝날_때까지_기다렸다가_404이고_FK_오류가_아니다() throws Exception {
        long owner = user(), mate = user();
        long team = teamWithMembers(owner, 1);
        teams.join(mate, codeOf(team));
        long exp = experience(owner);
        teams.share(owner, exp);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> delete = holdOpen(executor, ready, release, () -> experiences.delete(owner, exp));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> write = executor.submit(() -> feedbacks.create(mate, exp, "삭제와 겹친 피드백"));
            assertBlocked(write); // 경험 행 잠금을 기다린다
            release.countDown();
            delete.get(5, TimeUnit.SECONDS);
            assertApiError(write, HttpStatus.NOT_FOUND, "EXPERIENCE_NOT_FOUND");
            assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", exp)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 공유를_끄는_중의_피드백_쓰기는_기다렸다가_404() throws Exception {
        long owner = user(), mate = user();
        long team = teamWithMembers(owner, 1);
        teams.join(mate, codeOf(team));
        long exp = experience(owner);
        teams.share(owner, exp);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> unshare = holdOpen(executor, ready, release, () -> teams.unshare(owner, exp));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> write = executor.submit(() -> feedbacks.create(mate, exp, "공유 끄기와 겹친 피드백"));
            assertBlocked(write); // 주인이 잡은 경험 행 잠금을 기다린다
            release.countDown();
            unshare.get(5, TimeUnit.SECONDS);
            assertApiError(write, HttpStatus.NOT_FOUND, "EXPERIENCE_NOT_FOUND"); // 잠금을 얻은 뒤 공유를 다시 확인한다
            assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", exp)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    // ---- 탈퇴와 겹치는 경쟁 (JL11 × 탈퇴) ----

    @Test void 탈퇴_처리_중인_회원의_팀_만들기와_공유와_나가기는_탈퇴가_끝난_뒤_401이고_행이_남지_않는다() throws Exception {
        long creator = user(), sharer = user(), leaver = user();
        teams.join(sharer, codeOf(teamWithMembers(creator, 1)));
        teams.join(leaver, codeOf(teamWithMembers(user(), 1)));
        long exp = experience(sharer);
        var ready = new CountDownLatch(3);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(6);
        try {
            List<Future<?>> withdrawals3 = List.of(
                    holdOpen(executor, ready, release, () -> withdrawals.withdraw(creator, "password123")),
                    holdOpen(executor, ready, release, () -> withdrawals.withdraw(sharer, "password123")),
                    holdOpen(executor, ready, release, () -> withdrawals.withdraw(leaver, "password123")));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> create = executor.submit(() -> teams.create(creator, "탈퇴와 겹친 팀"));
            Future<?> share = executor.submit(() -> teams.share(sharer, exp));
            Future<?> leave = executor.submit(() -> teams.leave(leaver));
            for (Future<?> f : List.of(create, share, leave)) assertBlocked(f);
            release.countDown();
            for (Future<?> f : withdrawals3) f.get(5, TimeUnit.SECONDS);
            for (Future<?> f : List.of(create, share, leave)) assertApiError(f, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM team WHERE name=?", "탈퇴와 겹친 팀")).isZero();
            assertThat(count("SELECT COUNT(*) FROM team_share WHERE experience_id=?", exp)).isZero();
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id IN (?,?,?)", creator, sharer, leaver)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 탈퇴_처리_중인_팀원의_피드백_쓰기는_탈퇴가_끝난_뒤_401로_실패하고_피드백이_남지_않는다() throws Exception {
        long owner = user(), mate = user();
        teams.join(mate, codeOf(teamWithMembers(owner, 1)));
        long exp = experience(owner);
        teams.share(owner, exp);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(mate, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> write = executor.submit(() -> feedbacks.create(mate, exp, "탈퇴와 겹친 피드백"));
            assertBlocked(write); // 작성자의 users 행 잠금을 기다린다
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(write, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
            assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE author_id=?", mate)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 경험_주인이_탈퇴_처리_중이면_팀원의_피드백_쓰기는_기다렸다가_404이고_FK_오류가_아니다() throws Exception {
        long owner = user(), mate = user();
        teams.join(mate, codeOf(teamWithMembers(owner, 1)));
        long exp = experience(owner);
        teams.share(owner, exp);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> withdrawal = holdOpen(executor, ready, release, () -> withdrawals.withdraw(owner, "password123"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> write = executor.submit(() -> feedbacks.create(mate, exp, "주인 탈퇴와 겹친 피드백"));
            assertBlocked(write); // 지워지는 경험 행 잠금을 기다린다
            release.countDown();
            withdrawal.get(5, TimeUnit.SECONDS);
            assertApiError(write, HttpStatus.NOT_FOUND, "EXPERIENCE_NOT_FOUND");
            assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", exp)).isZero();
            assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", exp)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 팀원의_피드백이_커밋되기_전에_주인이_탈퇴하면_탈퇴가_기다렸다가_오류_없이_끝나고_피드백이_남지_않는다() throws Exception {
        long owner = user(), mate = user();
        teams.join(mate, codeOf(teamWithMembers(owner, 1)));
        long exp = experience(owner);
        teams.share(owner, exp);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> write = holdOpen(executor, ready, release, () -> feedbacks.create(mate, exp, "탈퇴보다 먼저 쓴 피드백"));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(owner, "password123"));
            assertBlocked(withdrawal); // 피드백이 잡은 경험 행 잠금을 기다린다
            release.countDown();
            write.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS); // FK 오류(500)가 나면 여기서 실패한다
            assertThat(count("SELECT COUNT(*) FROM users WHERE id=? AND status='WITHDRAWN'", owner)).isEqualTo(1);
            assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", exp)).isZero();
            assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", exp)).isZero();
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    @Test void 합류가_커밋되기_전에_탈퇴가_오면_탈퇴가_기다렸다가_오류_없이_끝나고_팀원_행이_남지_않는다() throws Exception {
        long creator = user(), joiner = user();
        long team = teamWithMembers(creator, 1);
        String code = codeOf(team);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var executor = Executors.newFixedThreadPool(2);
        try {
            Future<?> join = holdOpen(executor, ready, release, () -> teams.join(joiner, code));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> withdrawal = executor.submit(() -> withdrawals.withdraw(joiner, "password123"));
            assertBlocked(withdrawal); // 합류가 users 행을 잠가 두었다
            release.countDown();
            join.get(5, TimeUnit.SECONDS);
            withdrawal.get(5, TimeUnit.SECONDS);
            assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", joiner)).isZero();
            assertThat(count("SELECT COUNT(*) FROM team WHERE id=?", team)).isEqualTo(1); // 만든 사람의 팀은 남는다
        } finally { release.countDown(); executor.shutdownNow(); }
    }

}
