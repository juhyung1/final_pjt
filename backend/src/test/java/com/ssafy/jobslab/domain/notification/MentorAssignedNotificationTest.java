package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.auth.service.AdminUserService;
import com.ssafy.jobslab.domain.notification.event.MentorAssignedEvent;
import com.ssafy.jobslab.domain.notification.event.MentorRevokedEvent;

/**
 * 멘토 지정 알림. AFTER_COMMIT 리스너라 @Transactional 을 붙이지 않는다(AdminUserService 가 자기 트랜잭션을 커밋한다).
 * 행은 매번 새 회원 id 로만 세어 다른 테스트와 섞이지 않게 한다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class MentorAssignedNotificationTest {
    @Autowired AdminUserService admin;
    @Autowired JdbcTemplate db;
    @Autowired MockMvc mvc;
    @Autowired ApplicationEventPublisher events;
    @Autowired TransactionTemplate tx;

    private String login;

    private long newUser() {
        login = "mentor-noti-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, "x", "name", "nick");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private int count(long userId) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type='MENTOR_ASSIGNED'", Integer.class, userId);
    }

    @Test void 멘토로_지정하면_그_회원에게_알림이_한_건_생긴다() {
        long id = newUser();
        admin.changeRole(id, "MENTOR");
        assertThat(count(id)).isEqualTo(1);
        var row = db.queryForMap("SELECT target_type,target_id,message FROM notification WHERE user_id=?", id);
        assertThat(row.get("target_type")).isEqualTo("USER");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(id);
        assertThat(row.get("message")).isEqualTo("멘토로 지정되었어요.");
    }

    @Test void 이미_멘토인_회원을_다시_지정해도_알림은_늘지_않는다() {
        long id = newUser();
        admin.changeRole(id, "MENTOR");
        admin.changeRole(id, "MENTOR");
        assertThat(count(id)).isEqualTo(1);
    }

    private int count(long userId, String type) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type=?", Integer.class, userId, type);
    }

    @Test void 멘토에서_해제하면_해제_알림이_가고_다시_지정하면_지정_알림이_또_간다() {
        long id = newUser();
        admin.changeRole(id, "MENTOR");
        assertThat(count(id)).isEqualTo(1);
        admin.changeRole(id, "USER");
        assertThat(count(id, "MENTOR_REVOKED")).isEqualTo(1);
        assertThat(db.queryForObject("SELECT message FROM notification WHERE user_id=? AND type='MENTOR_REVOKED'", String.class, id))
                .isEqualTo("멘토 역할이 해제되었어요.");
        admin.changeRole(id, "MENTOR");
        assertThat(count(id)).isEqualTo(2);
        admin.changeRole(id, "USER");
        assertThat(count(id, "MENTOR_REVOKED")).isEqualTo(2);
    }

    // 한 트랜잭션에서 잇달아 만들면 여러 이벤트가 같은 1/1000초에 생긴다. 키가 시각이면 그때 뒤의 알림이 중복으로 버려졌다.
    @Test void 같은_순간에_잇달아_발행해도_지정과_해제_알림이_하나도_빠지지_않는다() {
        long id = newUser();
        tx.executeWithoutResult(status -> {
            for (int i = 0; i < 50; i++) {
                events.publishEvent(new MentorAssignedEvent(id));
                events.publishEvent(new MentorRevokedEvent(id));
            }
        });
        assertThat(count(id)).isEqualTo(50);
        assertThat(count(id, "MENTOR_REVOKED")).isEqualTo(50);
    }

    @Test void 같은_이벤트를_두_번_처리해도_알림은_하나다() {
        long id = newUser();
        var assigned = new MentorAssignedEvent(id);
        var revoked = new MentorRevokedEvent(id);
        tx.executeWithoutResult(status -> {
            events.publishEvent(assigned);
            events.publishEvent(assigned);
            events.publishEvent(revoked);
            events.publishEvent(revoked);
        });
        assertThat(count(id)).isEqualTo(1);
        assertThat(count(id, "MENTOR_REVOKED")).isEqualTo(1);
    }

    @Test void 멘토가_아닌_회원을_USER_로_바꾸거나_같은_역할이면_해제_알림이_없다() {
        long id = newUser();
        admin.changeRole(id, "USER");
        assertThat(count(id, "MENTOR_REVOKED")).isZero();
        admin.changeRole(id, "MENTOR");
        admin.changeRole(id, "MENTOR");
        assertThat(count(id, "MENTOR_REVOKED")).isZero();
    }

    @Test void 해제_알림은_해제된_본인에게만_간다() {
        long target = newUser();
        long bystander = newUser();
        admin.changeRole(target, "MENTOR");
        admin.changeRole(target, "USER");
        assertThat(count(bystander, "MENTOR_REVOKED")).isZero();
        assertThat(count(bystander)).isZero();
    }

    @Test void 다른_회원은_알림을_받지_않고_USER_지정도_알림이_없다() {
        long target = newUser();
        long bystander = newUser();
        long plain = newUser();
        admin.changeRole(target, "MENTOR");
        admin.changeRole(plain, "USER");
        assertThat(count(bystander)).isZero();
        assertThat(count(plain)).isZero();
    }

    @Test void 알림_목록_응답에_MENTOR_ASSIGNED_종류가_나온다() throws Exception {
        long id = newUser();
        String me = login;
        admin.changeRole(id, "MENTOR");
        mvc.perform(get("/api/notifications").with(user(me))).andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].type").value("MENTOR_ASSIGNED"))
                .andExpect(jsonPath("$.content[0].targetType").value("USER"))
                .andExpect(jsonPath("$.content[0].message").value("멘토로 지정되었어요."));
    }
}
