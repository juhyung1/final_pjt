package com.ssafy.jobslab.domain.community;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "follow-me")
class FollowApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    long me, other, gone;

    // ScrapApiTest와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다 (공유 컨텍스트의 CSRF 저장소를 바꾸지 않게).
    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    @BeforeEach void users() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('follow-me','x','a','나'),('follow-other','x','b','상대')");
        db.update("INSERT INTO users (login_id,password_hash,name,nickname,status) VALUES ('follow-gone','','','탈퇴한 사용자','WITHDRAWN')");
        me = db.queryForObject("SELECT id FROM users WHERE login_id='follow-me'", Long.class);
        other = db.queryForObject("SELECT id FROM users WHERE login_id='follow-other'", Long.class);
        gone = db.queryForObject("SELECT id FROM users WHERE login_id='follow-gone'", Long.class);
    }

    @Test void 공개_프로필은_멘토_표시와_관심_직무와_공개_글의_게시판을_주고_권한은_주지_않는다() throws Exception {
        db.update("UPDATE users SET role='MENTOR' WHERE id=?", other);
        db.update("INSERT INTO user_interest_role (user_id, job_role_id) VALUES (?, 1)", other);
        db.update("INSERT INTO post (author_id, board_type, title, body, anonymous, visibility) VALUES (?,'FREE','공개 글','본문',FALSE,'PUBLIC'),(?,'FREE','익명 글','본문',TRUE,'PUBLIC')", other, other);
        String role = db.queryForObject("SELECT name FROM job_role WHERE id=1", String.class);
        mvc.perform(get("/api/users/{id}", other)).andExpect(status().isOk())
                .andExpect(jsonPath("$.mentor").value(true)).andExpect(jsonPath("$.role").doesNotExist())
                .andExpect(jsonPath("$.interestRoles[0]").value(role))
                .andExpect(jsonPath("$.activities.length()").value(1)).andExpect(jsonPath("$.activities[0].boardType").value("FREE"))
                .andExpect(jsonPath("$.activities[0].createdAt").isNotEmpty());
        mvc.perform(get("/api/users/{id}", me)).andExpect(jsonPath("$.mentor").value(false)).andExpect(jsonPath("$.interestRoles.length()").value(0));
    }

    @Test void 팔로우_중복_취소와_프로필_수() throws Exception {
        mvc.perform(post("/api/users/{id}/follow", other).with(this::realCsrf)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.following").value(true)).andExpect(jsonPath("$.followerCount").value(1));
        mvc.perform(post("/api/users/{id}/follow", other).with(this::realCsrf)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ALREADY_FOLLOWING"));
        mvc.perform(get("/api/users/{id}", other)).andExpect(status().isOk())
                .andExpect(jsonPath("$.me").value(false)).andExpect(jsonPath("$.following").value(true))
                .andExpect(jsonPath("$.followerCount").value(1)).andExpect(jsonPath("$.followingCount").value(0));
        mvc.perform(get("/api/users/{id}", me)).andExpect(jsonPath("$.me").value(true)).andExpect(jsonPath("$.followingCount").value(1));

        mvc.perform(delete("/api/users/{id}/follow", other).with(this::realCsrf)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/users/{id}/follow", other).with(this::realCsrf)).andExpect(status().isNoContent());
        mvc.perform(get("/api/users/{id}", other)).andExpect(jsonPath("$.following").value(false)).andExpect(jsonPath("$.followerCount").value(0));
    }

    @Test void 자기_자신은_409_없는_회원과_탈퇴_회원은_404() throws Exception {
        mvc.perform(post("/api/users/{id}/follow", me).with(this::realCsrf)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SELF_FOLLOW"));
        mvc.perform(post("/api/users/{id}/follow", gone).with(this::realCsrf)).andExpect(status().isNotFound());
        mvc.perform(post("/api/users/{id}/follow", 999_999).with(this::realCsrf)).andExpect(status().isNotFound());
        mvc.perform(delete("/api/users/{id}/follow", gone).with(this::realCsrf)).andExpect(status().isNotFound());
        mvc.perform(get("/api/users/{id}/followers", gone)).andExpect(status().isNotFound());
    }

    @Test void 팔로워_팔로잉_목록과_페이지() throws Exception {
        mvc.perform(post("/api/users/{id}/follow", other).with(this::realCsrf)).andExpect(status().isCreated());
        mvc.perform(post("/api/users/{id}/follow", me).with(user("follow-other")).with(this::realCsrf)).andExpect(status().isCreated());

        mvc.perform(get("/api/users/{id}/followers", other)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(me))
                .andExpect(jsonPath("$.content[0].nickname").value("나"));
        mvc.perform(get("/api/users/{id}/followings", me)).andExpect(jsonPath("$.content[0].id").value(other));
        mvc.perform(get("/api/users/{id}/followings", other)).andExpect(jsonPath("$.content[0].id").value(me));
        mvc.perform(get("/api/users/{id}/followers", other).param("page", "1")).andExpect(jsonPath("$.content.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/users/{id}/followers", other).param("size", "51")).andExpect(status().isBadRequest());
    }

    @Test @WithMockUser(username = "nobody-logged-in") void 활성_회원이_아니면_401() throws Exception {
        mvc.perform(get("/api/users/{id}/followers", other)).andExpect(status().isUnauthorized());
    }
}
