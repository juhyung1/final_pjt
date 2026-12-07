package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithAnonymousUser;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * 알림 조회·읽음 API (WD-01, API 명세 2.15). 알림 행은 JdbcTemplate 으로 직접 넣는다(만드는 쪽은 NotificationEventTest 가 본다).
 * SSE 는 NotificationStreamApiTest 가 본다. 인증 없이 부르는 경우의 401·CSRF 403 은 이 클래스와 SecurityCrossTest 가 함께 본다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "noti-me")
class NotificationApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    long me, other, actor, gone;

    // ScrapApiTest·FollowApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    @BeforeEach void users() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('noti-me','x','a','나'),('noti-other','x','b','남'),('noti-actor','x','c','김멘토')");
        db.update("INSERT INTO users (login_id,password_hash,name,nickname,status) VALUES ('noti-gone','','','탈퇴한 사용자','WITHDRAWN')");
        me = id("noti-me"); other = id("noti-other"); actor = id("noti-actor"); gone = id("noti-gone");
    }

    long id(String login) { return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login); }

    /** readAt 이 null 이면 안 읽음. createdAt 은 정렬을 확인하려고 직접 정한다. */
    long notification(long user, String type, String targetType, long targetId, Long actorId, String readAt, String createdAt) {
        db.update("INSERT INTO notification(user_id,type,target_type,target_id,actor_id,message,read_at,created_at) VALUES (?,?,?,?,?,?,?,?)",
                user, type, targetType, targetId, actorId, "문구-" + type, readAt == null ? null : Timestamp.valueOf(readAt), Timestamp.valueOf(createdAt));
        return db.queryForObject("SELECT MAX(id) FROM notification", Long.class);
    }

    // ---- 목록 ----

    @Test void 목록은_내_알림만_최신순으로_돌려주고_행위자_닉네임을_붙인다() throws Exception {
        long oldest = notification(me, "FOLLOWED", "USER", actor, actor, "2026-12-05 09:30:00", "2026-12-05 09:00:00");
        long tieA = notification(me, "POST_COMMENT", "POST", 7, actor, null, "2026-12-05 10:00:00");
        long tieB = notification(me, "TEAM_JOINED", "TEAM", 3, gone, null, "2026-12-05 10:00:00");
        long system = notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", 31, null, null, "2026-12-05 08:00:00");
        notification(other, "POST_COMMENT", "POST", 9, actor, null, "2026-12-05 11:00:00");

        mvc.perform(get("/api/notifications")).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(4)).andExpect(jsonPath("$.page").value(0)).andExpect(jsonPath("$.size").value(20))
                // created_at 내림차순, 같으면 id 내림차순: 10:00 두 건(tieB 가 id 가 커서 먼저) → 09:00(oldest) → 08:00(system)
                .andExpect(jsonPath("$.content[0].id").value(tieB)).andExpect(jsonPath("$.content[1].id").value(tieA))
                .andExpect(jsonPath("$.content[2].id").value(oldest)).andExpect(jsonPath("$.content[3].id").value(system))
                .andExpect(jsonPath("$.content[0].actorNickname").value("탈퇴한 사용자"))
                .andExpect(jsonPath("$.content[0].actorId").value(gone))
                .andExpect(jsonPath("$.content[1].type").value("POST_COMMENT")).andExpect(jsonPath("$.content[1].targetType").value("POST"))
                .andExpect(jsonPath("$.content[1].targetId").value(7)).andExpect(jsonPath("$.content[1].actorNickname").value("김멘토"))
                .andExpect(jsonPath("$.content[1].message").value("문구-POST_COMMENT")).andExpect(jsonPath("$.content[1].readAt").doesNotExist())
                .andExpect(jsonPath("$.content[1].createdAt").value("2026-12-05T10:00:00"))
                .andExpect(jsonPath("$.content[2].readAt").value("2026-12-05T09:30:00"))
                .andExpect(jsonPath("$.content[3].actorId").doesNotExist()).andExpect(jsonPath("$.content[3].actorNickname").doesNotExist());
    }

    long aiJob(long owner, String feature, String key, Long snapshot, Long jobRole, Long posting, Long experience, Long experiment) {
        db.update("INSERT INTO ai_job(owner_id,snapshot_id,job_role_id,posting_id,experience_id,experiment_id,feature,status,idempotency_key) VALUES (?,?,?,?,?,?,?,'SUCCEEDED',?)",
                owner, snapshot, jobRole, posting, experience, experiment, feature, key);
        return db.queryForObject("SELECT id FROM ai_job WHERE idempotency_key=?", Long.class, key);
    }

    @Test void AI_JOB_알림은_작업의_기능과_이동용_id를_돌려주고_다른_알림은_null이다() throws Exception {
        db.update("INSERT INTO job_posting (provider, title, company, job_role_id, career_condition, body) VALUES ('MANUAL', '테스트 공고', '테스트', 1, 'ANY', 'b')");
        long posting = db.queryForObject("SELECT MAX(id) FROM job_posting", Long.class);
        long tag = aiJob(me, "SKILL_TAG", "ids-tag", null, null, null, 41L, null);
        long helper = aiJob(me, "POSTING_HELPER", "ids-helper", null, null, posting, null, null);
        long retro = aiJob(me, "RETRO", "ids-retro", null, 1L, null, null, 52L);
        long oldRetro = aiJob(me, "RETRO", "ids-old-retro", null, 1L, null, null, null);
        long foreign = aiJob(other, "SKILL_TAG", "ids-foreign", null, null, null, 99L, null);
        notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", tag, null, null, "2026-12-07 10:00:00");
        notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", helper, null, null, "2026-12-07 10:01:00");
        notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", retro, null, null, "2026-12-07 10:02:00");
        notification(me, "AI_JOB_FAILED", "AI_JOB", oldRetro, null, null, "2026-12-07 10:03:00");
        notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", foreign, null, null, "2026-12-07 10:04:00"); // 남의 작업 id 는 새지 않는다
        notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", 987654, null, null, "2026-12-07 10:05:00"); // 지워진 작업
        notification(me, "POST_COMMENT", "POST", tag, actor, null, "2026-12-07 10:06:00"); // target_id 가 ai_job id 와 같아도 조인하지 않는다

        mvc.perform(get("/api/notifications")).andExpect(status().isOk()).andExpect(jsonPath("$.content", hasSize(7)))
                .andExpect(jsonPath("$.content[6].aiFeature").value("SKILL_TAG")).andExpect(jsonPath("$.content[6].experienceId").value(41))
                .andExpect(jsonPath("$.content[6].postingId").doesNotExist()).andExpect(jsonPath("$.content[6].experimentId").doesNotExist())
                .andExpect(jsonPath("$.content[5].aiFeature").value("POSTING_HELPER")).andExpect(jsonPath("$.content[5].postingId").value(posting))
                .andExpect(jsonPath("$.content[5].experienceId").doesNotExist())
                .andExpect(jsonPath("$.content[4].aiFeature").value("RETRO")).andExpect(jsonPath("$.content[4].experimentId").value(52))
                .andExpect(jsonPath("$.content[4].jobRoleId").value(1)).andExpect(jsonPath("$.content[4].snapshotId").doesNotExist())
                .andExpect(jsonPath("$.content[3].aiFeature").value("RETRO")).andExpect(jsonPath("$.content[3].experimentId").doesNotExist()) // 이전 RETRO 행
                .andExpect(jsonPath("$.content[2].aiFeature").doesNotExist()).andExpect(jsonPath("$.content[2].experienceId").doesNotExist())
                .andExpect(jsonPath("$.content[1].aiFeature").doesNotExist())
                .andExpect(jsonPath("$.content[0].type").value("POST_COMMENT")).andExpect(jsonPath("$.content[0].aiFeature").doesNotExist())
                .andExpect(jsonPath("$.content[0].experienceId").doesNotExist());
    }

    @Test void 읽음_처리_응답에도_AI_이동용_id가_있다() throws Exception {
        long job = aiJob(me, "RETRO", "ids-read", null, 1L, null, null, 61L);
        long n = notification(me, "AI_JOB_SUCCEEDED", "AI_JOB", job, null, null, "2026-12-07 11:00:00");

        mvc.perform(patch("/api/notifications/" + n + "/read").with(this::realCsrf)).andExpect(status().isOk())
                .andExpect(jsonPath("$.aiFeature").value("RETRO")).andExpect(jsonPath("$.experimentId").value(61));
    }

    @Test void 페이지와_unreadOnly() throws Exception {
        for (int i = 0; i < 5; i++) notification(me, "FOLLOWED", "USER", actor, actor, i % 2 == 0 ? "2026-12-05 12:00:00" : null, "2026-12-05 09:0" + i + ":00");

        mvc.perform(get("/api/notifications").param("size", "2").param("page", "1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2))).andExpect(jsonPath("$.totalElements").value(5))
                .andExpect(jsonPath("$.content[0].createdAt").value("2026-12-05T09:02:00"));
        mvc.perform(get("/api/notifications").param("unreadOnly", "true")).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2)).andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.content[0].readAt").doesNotExist()).andExpect(jsonPath("$.content[1].readAt").doesNotExist());
        mvc.perform(get("/api/notifications").param("page", "9")).andExpect(jsonPath("$.content", hasSize(0)))
                .andExpect(jsonPath("$.totalElements").value(5));
    }

    @Test void 알림이_없으면_빈_페이지() throws Exception {
        mvc.perform(get("/api/notifications")).andExpect(status().isOk()).andExpect(jsonPath("$.content", hasSize(0)))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void 쪽_범위를_벗어나면_400_INVALID_PAGE() throws Exception {
        for (String[] bad : new String[][] { { "page", "-1" }, { "size", "0" }, { "size", "51" } }) {
            mvc.perform(get("/api/notifications").param(bad[0], bad[1])).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        }
        mvc.perform(get("/api/notifications").param("size", "50")).andExpect(status().isOk());
    }

    @Test void 형식이_틀린_값은_400_BAD_REQUEST() throws Exception {
        mvc.perform(get("/api/notifications").param("page", "abc")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        mvc.perform(get("/api/notifications").param("size", "x")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        mvc.perform(get("/api/notifications").param("unreadOnly", "maybe")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"));
        mvc.perform(patch("/api/notifications/abc/read").with(this::realCsrf)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    // ---- unread-count ----

    @Test void 안_읽은_수는_내_안_읽은_알림만_센다() throws Exception {
        mvc.perform(get("/api/notifications/unread-count")).andExpect(status().isOk()).andExpect(jsonPath("$.count").value(0));
        notification(me, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 09:00:00");
        notification(me, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 09:01:00");
        notification(me, "FOLLOWED", "USER", actor, actor, "2026-12-05 09:30:00", "2026-12-05 09:02:00");
        notification(other, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 09:03:00");

        mvc.perform(get("/api/notifications/unread-count")).andExpect(jsonPath("$.count").value(2));
    }

    // ---- 한 건 읽음 ----

    @Test void 읽음_처리하면_처리_뒤_모양을_돌려주고_안_읽은_수가_줄어든다() throws Exception {
        long n = notification(me, "POST_COMMENT", "POST", 7, actor, null, "2026-12-05 10:00:00");
        notification(me, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 10:01:00");

        mvc.perform(patch("/api/notifications/{id}/read", n).with(this::realCsrf)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(n)).andExpect(jsonPath("$.type").value("POST_COMMENT"))
                .andExpect(jsonPath("$.actorNickname").value("김멘토")).andExpect(jsonPath("$.readAt").isNotEmpty())
                .andExpect(jsonPath("$.createdAt").value("2026-12-05T10:00:00"));

        mvc.perform(get("/api/notifications/unread-count")).andExpect(jsonPath("$.count").value(1));
    }

    @Test void 이미_읽은_알림을_다시_읽음_처리해도_readAt을_덮어쓰지_않는다() throws Exception {
        long n = notification(me, "POST_COMMENT", "POST", 7, actor, "2026-12-05 09:30:00", "2026-12-05 09:00:00");

        mvc.perform(patch("/api/notifications/{id}/read", n).with(this::realCsrf)).andExpect(status().isOk())
                .andExpect(jsonPath("$.readAt").value("2026-12-05T09:30:00"));
        mvc.perform(patch("/api/notifications/{id}/read", n).with(this::realCsrf)).andExpect(status().isOk())
                .andExpect(jsonPath("$.readAt").value("2026-12-05T09:30:00"));
        assertThat(db.queryForObject("SELECT read_at FROM notification WHERE id=?", Timestamp.class, n)).isEqualTo(Timestamp.valueOf("2026-12-05 09:30:00"));
    }

    @Test void 남의_알림과_없는_알림은_같은_404이고_남의_알림은_바뀌지_않는다() throws Exception {
        long theirs = notification(other, "POST_COMMENT", "POST", 7, actor, null, "2026-12-05 10:00:00");

        mvc.perform(patch("/api/notifications/{id}/read", theirs).with(this::realCsrf)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOTIFICATION_NOT_FOUND")).andExpect(jsonPath("$.message").value("알림을 찾을 수 없어요."));
        mvc.perform(patch("/api/notifications/{id}/read", 999_999).with(this::realCsrf)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOTIFICATION_NOT_FOUND"));
        assertThat(db.queryForObject("SELECT read_at FROM notification WHERE id=?", Timestamp.class, theirs)).isNull();
    }

    // ---- 전체 읽음 ----

    @Test void 전체_읽음은_내_안_읽은_알림만_바꾸고_건수를_돌려준다() throws Exception {
        long mine1 = notification(me, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 09:00:00");
        notification(me, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 09:01:00");
        long mineRead = notification(me, "FOLLOWED", "USER", actor, actor, "2026-12-05 09:30:00", "2026-12-05 09:02:00");
        long theirs = notification(other, "FOLLOWED", "USER", actor, actor, null, "2026-12-05 09:03:00");

        mvc.perform(patch("/api/notifications/read-all").with(this::realCsrf)).andExpect(status().isOk())
                .andExpect(jsonPath("$.updatedCount").value(2));

        mvc.perform(get("/api/notifications/unread-count")).andExpect(jsonPath("$.count").value(0));
        assertThat(db.queryForObject("SELECT read_at FROM notification WHERE id=?", Timestamp.class, mine1)).isNotNull();
        assertThat(db.queryForObject("SELECT read_at FROM notification WHERE id=?", Timestamp.class, mineRead)).isEqualTo(Timestamp.valueOf("2026-12-05 09:30:00"));
        assertThat(db.queryForObject("SELECT read_at FROM notification WHERE id=?", Timestamp.class, theirs)).isNull();

        mvc.perform(patch("/api/notifications/read-all").with(this::realCsrf)).andExpect(jsonPath("$.updatedCount").value(0));
    }

    // ---- 인증·CSRF ----

    @Test void PATCH는_CSRF_헤더가_없으면_403() throws Exception {
        long n = notification(me, "POST_COMMENT", "POST", 7, actor, null, "2026-12-05 10:00:00");

        mvc.perform(patch("/api/notifications/{id}/read", n)).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        mvc.perform(patch("/api/notifications/read-all")).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("FORBIDDEN"));
        assertThat(db.queryForObject("SELECT read_at FROM notification WHERE id=?", Timestamp.class, n)).isNull();
    }

    @Test @WithAnonymousUser void 비로그인은_다섯_API_모두_401() throws Exception {
        mvc.perform(get("/api/notifications")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/notifications/unread-count")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/notifications/stream").accept("text/event-stream")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(patch("/api/notifications/1/read").with(this::realCsrf)).andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/notifications/read-all").with(this::realCsrf)).andExpect(status().isUnauthorized());
    }

    @Test @WithMockUser(username = "noti-nobody") void 활성_회원이_아니면_401() throws Exception {
        mvc.perform(get("/api/notifications")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        mvc.perform(get("/api/notifications/unread-count")).andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/notifications/read-all").with(this::realCsrf)).andExpect(status().isUnauthorized());
    }

    @Test @WithMockUser(username = "noti-gone") void 탈퇴한_회원의_세션은_401() throws Exception {
        mvc.perform(get("/api/notifications")).andExpect(status().isUnauthorized());
    }
}
