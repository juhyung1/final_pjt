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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import com.ssafy.jobslab.domain.auth.service.AdminUserService;

/**
 * 멘토 지정 알림. AFTER_COMMIT 리스너라 @Transactional 을 붙이지 않는다(AdminUserService 가 자기 트랜잭션을 커밋한다).
 * 행은 매번 새 회원 id 로만 세어 다른 테스트와 섞이지 않게 한다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test")
class MentorAssignedNotificationTest {
    @Autowired AdminUserService admin;
    @Autowired JdbcTemplate db;
    @Autowired MockMvc mvc;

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

    @Test void 멘토에서_해제하거나_다시_지정해도_새_알림은_없다() {
        long id = newUser();
        admin.changeRole(id, "MENTOR");
        admin.changeRole(id, "USER");
        assertThat(count(id)).isEqualTo(1);
        admin.changeRole(id, "MENTOR");
        assertThat(count(id)).isEqualTo(1);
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
