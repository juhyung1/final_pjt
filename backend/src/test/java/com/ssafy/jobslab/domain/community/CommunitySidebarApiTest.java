package com.ssafy.jobslab.domain.community;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * 12/21 QA: 커뮤니티 사이드바의 인기글 Top 3(최근 7일 좋아요순)와 내 활동(쓴 글·좋아요·댓글·스크랩).
 * 글·좋아요·댓글·스크랩은 작성 시각을 정하려고 JdbcTemplate 으로 바로 넣는다.
 */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "side-me")
class CommunitySidebarApiTest {

    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;

    long me, a, b, c;

    long user(String login, String nickname) {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES (?,'x','이름',?)", login, nickname);
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    /** daysAgo 일 전(서울 시각)에 쓴 글. */
    long post(long author, String title, int daysAgo, String visibility, int views) {
        db.update("INSERT INTO post (author_id,board_type,title,body,visibility,anonymous,created_at,view_count) VALUES (?,'FREE',?,'본문',?,FALSE,?,?)",
                author, title, visibility, Timestamp.valueOf(LocalDateTime.now(SEOUL).minusDays(daysAgo).withNano(0)), views);
        return db.queryForObject("SELECT MAX(id) FROM post", Long.class);
    }

    void like(long post, long... users) {
        for (long u : users) db.update("INSERT INTO post_like (post_id,user_id) VALUES (?,?)", post, u);
    }

    @BeforeEach void users() {
        me = user("side-me", "사이드나");
        a = user("side-a", "가");
        b = user("side-b", "나나");
        c = user("side-c", "다");
    }

    @Test void 인기글은_최근_7일_공개_글을_좋아요순으로_3개까지_비로그인도_본다() throws Exception {
        long three = post(a, "좋아요 셋", 2, "PUBLIC", 0);
        like(three, me, b, c);
        long two = post(b, "좋아요 둘", 5, "PUBLIC", 0);
        like(two, a, c);
        long oneMoreViews = post(c, "좋아요 하나 조회 많음", 1, "PUBLIC", 10);
        like(oneMoreViews, a);
        long oneFewerViews = post(a, "좋아요 하나 조회 적음", 3, "PUBLIC", 5); // 넷째라 빠진다
        like(oneFewerViews, b);
        like(post(a, "8일 지난 글", 8, "PUBLIC", 0), me, b, c); // 7일이 지나 빠진다
        post(b, "좋아요 없는 새 글", 0, "PUBLIC", 99); // 좋아요가 없어 빠진다
        like(post(c, "비공개 글", 1, "PRIVATE", 0), me, a, b); // 비공개라 빠진다

        mvc.perform(get("/api/posts/popular").with(anonymous())).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[*].id", contains((int) three, (int) two, (int) oneMoreViews)))
                .andExpect(jsonPath("$[0].likeCount").value(3))
                .andExpect(jsonPath("$[0].title").value("좋아요 셋"))
                .andExpect(jsonPath("$[0].author.nickname").value("가"))
                .andExpect(jsonPath("$[0].likedByMe").value(false));
        // 로그인하면 내가 누른 좋아요가 보인다
        mvc.perform(get("/api/posts/popular")).andExpect(jsonPath("$[0].likedByMe").value(true));
    }

    @Test void 인기글이_없으면_빈_목록이다() throws Exception {
        post(a, "좋아요 없는 글", 1, "PUBLIC", 3);
        mvc.perform(get("/api/posts/popular").with(anonymous())).andExpect(status().isOk()).andExpect(jsonPath("$", hasSize(0)));
    }

    @Test void 내_활동은_쓴_글_좋아요_댓글_스크랩을_세고_종류별로_최신_글순_목록을_준다() throws Exception {
        long mine = post(me, "내 공개 글", 3, "PUBLIC", 0);
        long minePrivate = post(me, "내 비공개 글", 1, "PRIVATE", 0); // 내 글은 비공개도 내 활동에 든다
        long liked = post(a, "좋아요한 글", 2, "PUBLIC", 0);
        like(liked, me, b);
        like(post(b, "남의 비공개 글", 2, "PRIVATE", 0), me); // 남의 비공개 글은 빠진다
        long commented = post(b, "댓글 단 글", 4, "PUBLIC", 0);
        db.update("INSERT INTO comment (post_id,author_id,body) VALUES (?,?,'첫 댓글'),(?,?,'둘째 댓글'),(?,?,'내 글 댓글')",
                commented, me, commented, me, mine, me);
        long scrapped = post(c, "스크랩한 글", 5, "PUBLIC", 0);
        db.update("INSERT INTO post_scrap (post_id,user_id) VALUES (?,?)", scrapped, me);
        db.update("INSERT INTO post_scrap (post_id,user_id) VALUES (?,?)", liked, a); // 남의 스크랩은 세지 않는다

        mvc.perform(get("/api/users/me/post-activity")).andExpect(status().isOk())
                .andExpect(jsonPath("$.written").value(2))
                .andExpect(jsonPath("$.liked").value(1))
                .andExpect(jsonPath("$.commented").value(2)) // 한 글에 댓글 둘이어도 글 하나
                .andExpect(jsonPath("$.scrapped").value(1));

        mvc.perform(get("/api/users/me/posts").param("type", "WRITTEN")).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[*].id", contains((int) minePrivate, (int) mine)));
        mvc.perform(get("/api/users/me/posts").param("type", "LIKED"))
                .andExpect(jsonPath("$.content[*].id", contains((int) liked)))
                .andExpect(jsonPath("$.content[0].likedByMe").value(true));
        mvc.perform(get("/api/users/me/posts").param("type", "COMMENTED"))
                .andExpect(jsonPath("$.content[*].id", contains((int) mine, (int) commented)));
        mvc.perform(get("/api/users/me/posts").param("type", "SCRAPPED").param("size", "1"))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].scrappedByMe").value(true));
    }

    @Test void 내_활동은_회원만_보고_종류와_쪽_값을_검사한다() throws Exception {
        mvc.perform(get("/api/users/me/post-activity").with(anonymous())).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me/posts").param("type", "WRITTEN").with(anonymous())).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/users/me/posts").param("type", "FOLLOWED")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ACTIVITY_TYPE"));
        mvc.perform(get("/api/users/me/posts")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_ACTIVITY_TYPE"));
        mvc.perform(get("/api/users/me/posts").param("type", "LIKED").param("size", "51")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        mvc.perform(get("/api/users/me/post-activity")).andExpect(status().isOk()).andExpect(jsonPath("$.written").value(0));
    }
}
