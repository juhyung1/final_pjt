package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.List;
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
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.experience.ExperienceService;
import com.ssafy.jobslab.domain.notification.NotificationMessages;
import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.team.service.FeedbackService;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 알림 이벤트 연결 (WD-06): 실제 서비스(피드백 쓰기·채택·팀 합류) → 이벤트 → AFTER_COMMIT 리스너 → notification 행까지 한 줄로 본다.
 * AFTER_COMMIT 은 진짜 커밋이 있어야 실행되므로 @Transactional 을 붙이지 않는다. 행은 매번 새로 만든 회원 id 로만 세어 다른 테스트와 섞이지 않게 한다.
 * 거절 경로는 "잘못 발행되면 제3자에게 알림이 가는" 경우만 고른다(내가 나에게 가는 알림은 리스너가 어차피 건너뛰어 발행 실수를 가린다).
 */
@SpringBootTest
@ActiveProfiles("test")
class TeamNotificationFlowTest {

    @Autowired JdbcTemplate db;
    @Autowired TeamService teams;
    @Autowired FeedbackService feedbacks;
    @Autowired ExperienceService experiences;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;

    long user() {
        String login = "wd06-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    long experience(long owner) {
        return experiences.create(owner, new ExperienceService.Request(LocalDate.now(), "SELF", "wd06 notification", null, List.of(new ExperienceService.TagInput(1L, 1))));
    }

    int received(long userId, NotificationType type) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type=?", Integer.class, userId, type.name());
    }

    Map<String, Object> only(long userId, NotificationType type) {
        return db.queryForMap("SELECT target_type,target_id,actor_id,message,dedupe_key FROM notification WHERE user_id=? AND type=?", userId, type.name());
    }

    /** 주인이 팀을 만들고 경험 하나를 공유하고, 작성자가 그 팀에 합류한 상태. */
    record Scene(long owner, long author, long team, long experience, String code) {}

    Scene scene() {
        long owner = user(), author = user();
        String code = teams.create(owner, "알림팀").inviteCode();
        long exp = experience(owner);
        teams.share(owner, exp);
        teams.join(author, code);
        long team = db.queryForObject("SELECT team_id FROM team_member WHERE user_id=?", Long.class, owner);
        return new Scene(owner, author, team, exp, code);
    }

    long feedbackBy(Scene s) { return feedbacks.create(s.author(), s.experience(), "고쳐 보세요").id(); }

    /** 바깥 트랜잭션 안에서 work 를 하고 되돌린다. 서비스는 이 트랜잭션에 합류하므로 커밋이 없으면 AFTER_COMMIT 리스너도 돌지 않는다. */
    void rolledBack(Runnable work) {
        tx.executeWithoutResult(status -> {
            work.run();
            status.setRollbackOnly();
        });
    }

    // ---- 피드백 쓰기 ----

    @Test void 피드백을_쓰면_경험_주인에게만_TEAM_FEEDBACK_알림이_한_건_생긴다() {
        Scene s = scene();

        feedbackBy(s);

        assertThat(received(s.owner(), NotificationType.TEAM_FEEDBACK)).isEqualTo(1);
        var row = only(s.owner(), NotificationType.TEAM_FEEDBACK);
        assertThat(row.get("target_type")).isEqualTo("EXPERIENCE");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(s.experience());
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(s.author());
        assertThat(row.get("message")).isEqualTo("내 경험 'wd06 notification'에 새 피드백이 도착했어요.");
        assertThat(row.get("dedupe_key")).isNull();
        assertThat(received(s.author(), NotificationType.TEAM_FEEDBACK)).isZero();
    }

    @Test void 피드백_쓰기가_롤백되면_알림이_없고_다시_쓰면_한_건이다() {
        Scene s = scene();

        rolledBack(() -> feedbackBy(s));
        assertThat(received(s.owner(), NotificationType.TEAM_FEEDBACK)).isZero();

        feedbackBy(s);
        assertThat(received(s.owner(), NotificationType.TEAM_FEEDBACK)).isEqualTo(1);
    }

    @Test void 공유되지_않은_경험에_피드백을_쓰려다_404면_주인에게_알림이_가지_않는다() {
        Scene s = scene();
        long unshared = experience(s.owner());

        assertThatThrownBy(() -> feedbacks.create(s.author(), unshared, "고쳐 보세요")).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        assertThat(received(s.owner(), NotificationType.TEAM_FEEDBACK)).isZero();
    }

    // ---- 채택 ----

    @Test void 채택하면_피드백_작성자에게_FEEDBACK_ADOPTED_알림이_한_건_생기고_다시_채택해도_늘지_않는다() {
        Scene s = scene();
        long feedback = feedbackBy(s);

        feedbacks.adopt(s.owner(), feedback);
        feedbacks.adopt(s.owner(), feedback); // 이미 채택돼 있어도 200

        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isEqualTo(1);
        var row = only(s.author(), NotificationType.FEEDBACK_ADOPTED);
        assertThat(row.get("target_type")).isEqualTo("EXPERIENCE");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(s.experience());
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(s.owner());
        assertThat(row.get("message")).isEqualTo("'wd06 notification'에 남긴 내 피드백이 채택됐어요.");
        assertThat(received(s.owner(), NotificationType.FEEDBACK_ADOPTED)).isZero();
    }

    // 채택 알림을 받는 사람은 피드백 작성자(경험 주인이 아니다)라서 /experiences/{id} 가 열리지 않는다(404 EXPERIENCE_NOT_FOUND).
    // 화면은 알림 type 으로 팀 화면(/team#shared-{경험 id})으로 보내므로 서버는 targetId 를 경험 id 로 유지해야 한다.
    @Test void 채택_알림의_대상_id_는_경험_id_로_남고_받는_사람은_경험_주인이_아니다() {
        Scene s = scene();
        long feedback = feedbackBy(s);

        feedbacks.adopt(s.owner(), feedback);

        var row = only(s.author(), NotificationType.FEEDBACK_ADOPTED);
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(s.experience());
        assertThat(db.queryForObject("SELECT user_id FROM experience WHERE id=?", Long.class, s.experience())).isNotEqualTo(s.author());
    }

    // 채택은 취소 뒤 다시 하면 상태가 실제로 바뀌어 이벤트가 또 발행되지만, 리스너가 dedupe_key("FEEDBACK_ADOPTED:" + 피드백 id)를 넣어
    // 같은 피드백의 채택 알림은 한 번만 저장된다(WD-01 알림 API PR, 팀원 요청). 이전에는 이 시나리오가 2건이었다.
    @Test void 다른_피드백의_채택_알림은_따로_간다() {
        Scene s = scene();
        long first = feedbackBy(s), second = feedbackBy(s);

        feedbacks.adopt(s.owner(), first);
        feedbacks.adopt(s.owner(), second);

        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isEqualTo(2);
    }

    // 주인은 공유를 끈 뒤에도, 작성자가 팀을 나간 뒤에도 채택할 수 있다. 그때는 작성자가 볼 수 없는 경험이므로 제목(현재 비공개 글)을 알림에 넣지 않는다.
    @Test void 공유를_끈_뒤_채택하면_경험_제목_없는_일반_문장으로_알린다() {
        Scene s = scene();
        long feedback = feedbackBy(s);
        teams.unshare(s.owner(), s.experience());
        db.update("UPDATE experience SET title=? WHERE id=?", "비공개로 고친 제목", s.experience());

        feedbacks.adopt(s.owner(), feedback);

        var row = only(s.author(), NotificationType.FEEDBACK_ADOPTED);
        assertThat(row.get("message")).isEqualTo("내 피드백이 채택됐어요.");
        assertThat(String.valueOf(row.get("message"))).doesNotContain("비공개");
    }

    @Test void 작성자가_팀을_나간_뒤_채택하면_경험_제목_없는_일반_문장으로_알린다() {
        Scene s = scene();
        long feedback = feedbackBy(s);
        teams.leave(s.author());

        feedbacks.adopt(s.owner(), feedback);

        assertThat(only(s.author(), NotificationType.FEEDBACK_ADOPTED).get("message")).isEqualTo("내 피드백이 채택됐어요.");
    }

    @Test void 작성자가_팀에_남아_있고_공유_중이면_채택_알림에_경험_제목이_들어간다() {
        Scene s = scene();
        long feedback = feedbackBy(s);
        db.update("UPDATE experience SET title=? WHERE id=?", "공유 중 제목", s.experience());

        feedbacks.adopt(s.owner(), feedback);

        assertThat(only(s.author(), NotificationType.FEEDBACK_ADOPTED).get("message")).isEqualTo("'공유 중 제목'에 남긴 내 피드백이 채택됐어요.");
    }

    @Test void 채택을_취소했다가_다시_채택해도_채택_알림은_한_건이다() {
        Scene s = scene();
        long feedback = feedbackBy(s);

        feedbacks.adopt(s.owner(), feedback);
        feedbacks.unadopt(s.owner(), feedback);
        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isEqualTo(1); // 취소는 알리지 않는다
        feedbacks.adopt(s.owner(), feedback);
        feedbacks.unadopt(s.owner(), feedback);
        feedbacks.adopt(s.owner(), feedback);

        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isEqualTo(1);
        assertThat(only(s.author(), NotificationType.FEEDBACK_ADOPTED).get("dedupe_key")).isEqualTo("FEEDBACK_ADOPTED:" + feedback);
    }

    @Test void 채택이_롤백되면_알림이_없고_다시_채택하면_한_건이다() {
        Scene s = scene();
        long feedback = feedbackBy(s);

        rolledBack(() -> feedbacks.adopt(s.owner(), feedback));
        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isZero();

        feedbacks.adopt(s.owner(), feedback);
        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isEqualTo(1);
    }

    @Test void 주인이_아닌_팀원이_채택하려다_403이면_작성자에게_알림이_가지_않는다() {
        Scene s = scene();
        long feedback = feedbackBy(s);
        long other = user();
        teams.join(other, s.code());

        assertThatThrownBy(() -> feedbacks.adopt(other, feedback)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(e.getCode()).isEqualTo("NOT_OWNER");
        });

        assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isZero();
        assertThat(db.queryForObject("SELECT adopted FROM peer_feedback WHERE id=?", Boolean.class, feedback)).isFalse();
    }

    @Test void 같은_피드백을_동시에_채택해도_알림은_한_건이다() throws Exception {
        Scene s = scene();
        long feedback = feedbackBy(s);
        var ready = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(2);
        try {
            // 첫 채택을 커밋 직전에 멈춘다(피드백 행 잠금을 쥔 채). 두 번째 채택은 그 잠금을 기다린다.
            Future<?> first = executor.submit(() -> tx.executeWithoutResult(status -> {
                feedbacks.adopt(s.owner(), feedback);
                ready.countDown();
                try { if (!release.await(5, TimeUnit.SECONDS)) throw new IllegalStateException("timeout"); }
                catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
            }));
            assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
            Future<?> second = executor.submit(() -> feedbacks.adopt(s.owner(), feedback));
            assertThatThrownBy(() -> second.get(300, TimeUnit.MILLISECONDS)).isInstanceOf(TimeoutException.class);

            release.countDown();
            first.get(5, TimeUnit.SECONDS);
            second.get(5, TimeUnit.SECONDS);

            // 두 번째는 잠금이 풀린 뒤 "이미 채택됨"을 보고 발행하지 않는다
            assertThat(received(s.author(), NotificationType.FEEDBACK_ADOPTED)).isEqualTo(1);
        } finally { release.countDown(); executor.shutdownNow(); }
    }

    // ---- 팀 합류 ----

    @Test void 합류하면_기존_팀원_모두에게_TEAM_JOINED_알림이_가고_합류한_본인에게는_없다() {
        long leader = user(), second = user(), third = user();
        String code = teams.create(leader, "알림팀").inviteCode();
        teams.join(second, code);
        teams.join(third, code);

        assertThat(received(leader, NotificationType.TEAM_JOINED)).isEqualTo(2);
        assertThat(received(second, NotificationType.TEAM_JOINED)).isEqualTo(1);
        assertThat(received(third, NotificationType.TEAM_JOINED)).isZero();
        var row = only(second, NotificationType.TEAM_JOINED);
        assertThat(row.get("target_type")).isEqualTo("TEAM");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(
                db.queryForObject("SELECT team_id FROM team_member WHERE user_id=?", Long.class, leader));
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(third);
        assertThat(row.get("message")).isEqualTo("새 팀원이 '알림팀' 팀에 합류했어요.");
    }

    @Test void 팀을_만들_때는_알림이_없다() {
        long leader = user();

        teams.create(leader, "알림팀");

        assertThat(received(leader, NotificationType.TEAM_JOINED)).isZero();
    }

    @Test void 합류가_롤백되면_알림이_없고_다시_합류하면_한_건이다() {
        long leader = user(), joiner = user();
        String code = teams.create(leader, "알림팀").inviteCode();

        rolledBack(() -> teams.join(joiner, code));
        assertThat(received(leader, NotificationType.TEAM_JOINED)).isZero();

        teams.join(joiner, code);
        assertThat(received(leader, NotificationType.TEAM_JOINED)).isEqualTo(1);
    }

    @Test void 이미_팀이_있는_사람이_다른_팀에_합류하려다_409면_그_팀에_알림이_가지_않는다() {
        long leaderA = user(), leaderB = user(), joiner = user();
        String codeA = teams.create(leaderA, "A팀").inviteCode();
        String codeB = teams.create(leaderB, "B팀").inviteCode();
        teams.join(joiner, codeA);

        assertThatThrownBy(() -> teams.join(joiner, codeB)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(e.getCode()).isEqualTo("ALREADY_IN_TEAM");
        });

        assertThat(received(leaderB, NotificationType.TEAM_JOINED)).isZero();
    }

    @Test void 정원이_찬_팀에_합류하려다_409면_팀원에게_알림이_가지_않는다() {
        long leader = user(), joiner = user();
        String code = teams.create(leader, "꽉 찬 팀").inviteCode();
        long team = db.queryForObject("SELECT team_id FROM team_member WHERE user_id=?", Long.class, leader);
        for (int i = 1; i < com.ssafy.jobslab.domain.team.dto.TeamDtos.MAX_MEMBERS; i++) {
            db.update("INSERT INTO team_member(team_id,user_id) VALUES (?,?)", team, user());
        }

        assertThatThrownBy(() -> teams.join(joiner, code)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo("TEAM_FULL"));

        assertThat(received(leader, NotificationType.TEAM_JOINED)).isZero();
    }

}
