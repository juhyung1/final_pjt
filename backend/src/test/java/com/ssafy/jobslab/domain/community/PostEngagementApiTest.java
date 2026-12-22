package com.ssafy.jobslab.domain.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.ObjectMapper;

/** 커뮤니티 글 조회수·좋아요·스크랩·신고 (WT-07). 로그인한 사람은 eng-me. */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "eng-me")
class PostEngagementApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    long me, other, third;

    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    MockHttpServletRequestBuilder act(MockHttpServletRequestBuilder b) { return b.with(this::realCsrf); }

    MockHttpServletRequestBuilder report(long id, String content) {
        return b(post("/api/posts/{id}/report", id)).contentType(MediaType.APPLICATION_JSON).content(content);
    }

    MockHttpServletRequestBuilder b(MockHttpServletRequestBuilder x) { return act(x); }

    long newPost(long authorId, String visibility) {
        db.update("INSERT INTO post (author_id, board_type, title, body, anonymous, visibility) VALUES (?, 'FREE', '제목', '본문', FALSE, ?)", authorId, visibility);
        return db.queryForObject("SELECT MAX(id) FROM post", Long.class);
    }

    long viewCount(long id) { return db.queryForObject("SELECT view_count FROM post WHERE id=?", Long.class, id); }

    @BeforeEach void users() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('eng-me','x','a','나'),('eng-other','x','b','상대'),('eng-third','x','c','제3')");
        me = db.queryForObject("SELECT id FROM users WHERE login_id='eng-me'", Long.class);
        other = db.queryForObject("SELECT id FROM users WHERE login_id='eng-other'", Long.class);
        third = db.queryForObject("SELECT id FROM users WHERE login_id='eng-third'", Long.class);
    }

    @Test void 조회수는_남이_열면_오르고_작성자_본인과_없는_글은_오르지_않는다() throws Exception {
        long mine = newPost(me, "PUBLIC"), theirs = newPost(other, "PUBLIC");
        mvc.perform(get("/api/posts/{id}", mine)).andExpect(status().isOk()).andExpect(jsonPath("$.viewCount").value(0));
        assertThat(viewCount(mine)).isZero();
        // 남의 글: 열 때마다 +1 (같은 사람이 반복해도 센다), 응답에는 오른 값
        mvc.perform(get("/api/posts/{id}", theirs)).andExpect(jsonPath("$.viewCount").value(1));
        mvc.perform(get("/api/posts/{id}", theirs)).andExpect(jsonPath("$.viewCount").value(2));
        // 비로그인도 센다
        mvc.perform(get("/api/posts/{id}", theirs).with(anonymous())).andExpect(jsonPath("$.viewCount").value(3));
        // 작성자 본인이 열면 안 오른다
        mvc.perform(get("/api/posts/{id}", theirs).with(user("eng-other"))).andExpect(jsonPath("$.viewCount").value(3));
        // 없는 글 404, 남의 비공개 글 404 (조회수 그대로)
        long hidden = newPost(other, "PRIVATE");
        mvc.perform(get("/api/posts/{id}", hidden)).andExpect(status().isNotFound());
        mvc.perform(get("/api/posts/{id}", 999999)).andExpect(status().isNotFound());
        assertThat(viewCount(hidden)).isZero();
    }

    @Test void 조회수는_수정시각을_바꾸지_않고_목록_상세에_새_필드가_있다() throws Exception {
        long id = newPost(other, "PUBLIC");
        db.update("UPDATE post SET updated_at = TIMESTAMP '2026-01-02 03:04:05' WHERE id=?", id);
        mvc.perform(get("/api/posts/{id}", id)).andExpect(status().isOk());
        assertThat(db.queryForObject("SELECT updated_at FROM post WHERE id=?", java.sql.Timestamp.class, id).toString())
                .startsWith("2026-01-02 03:04:05");
        mvc.perform(get("/api/posts")).andExpect(jsonPath("$.content[0].viewCount").value(1))
                .andExpect(jsonPath("$.content[0].likeCount").value(0))
                .andExpect(jsonPath("$.content[0].likedByMe").value(false))
                .andExpect(jsonPath("$.content[0].scrappedByMe").value(false));
    }

    @Test void 좋아요는_토글이고_글당_한_번이며_개수와_내가_눌렀는지가_보인다() throws Exception {
        long id = newPost(other, "PUBLIC");
        mvc.perform(act(post("/api/posts/{id}/like", id))).andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true)).andExpect(jsonPath("$.likeCount").value(1));
        mvc.perform(act(post("/api/posts/{id}/like", id)).with(user("eng-third"))).andExpect(jsonPath("$.likeCount").value(2));
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.likeCount").value(2)).andExpect(jsonPath("$.likedByMe").value(true));
        mvc.perform(get("/api/posts")).andExpect(jsonPath("$.content[0].likedByMe").value(true));
        mvc.perform(get("/api/posts/{id}", id).with(anonymous())).andExpect(jsonPath("$.likedByMe").value(false)).andExpect(jsonPath("$.likeCount").value(2));
        // 다시 누르면 취소. 행이 두 개가 되지 않는다.
        mvc.perform(act(post("/api/posts/{id}/like", id))).andExpect(jsonPath("$.liked").value(false)).andExpect(jsonPath("$.likeCount").value(1));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM post_like WHERE post_id=? AND user_id=?", Long.class, id, me)).isZero();
        mvc.perform(act(post("/api/posts/{id}/like", id))).andExpect(jsonPath("$.liked").value(true));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM post_like WHERE post_id=? AND user_id=?", Long.class, id, me)).isEqualTo(1L);
    }

    @Test void 스크랩은_토글이고_공고_스크랩과_섞이지_않는다() throws Exception {
        long id = newPost(other, "PUBLIC");
        mvc.perform(act(post("/api/posts/{id}/scrap", id))).andExpect(status().isOk()).andExpect(jsonPath("$.scrapped").value(true)).andExpect(jsonPath("$.scrapCount").value(1));
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.scrappedByMe").value(true));
        mvc.perform(get("/api/posts/{id}", id).with(user("eng-third"))).andExpect(jsonPath("$.scrappedByMe").value(false)).andExpect(jsonPath("$.scrapCount").value(1));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM scrap", Long.class)).isZero();
        mvc.perform(act(post("/api/posts/{id}/scrap", id))).andExpect(jsonPath("$.scrapped").value(false)).andExpect(jsonPath("$.scrapCount").value(0));
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.scrappedByMe").value(false));
    }

    @Test void 신고는_사유와_메모를_기록하고_글은_그대로_보인다() throws Exception {
        long id = newPost(other, "PUBLIC");
        mvc.perform(report(id, "{\"reason\":\"SPAM\",\"memo\":\"  광고예요  \"}")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.reported").value(true));
        assertThat(db.queryForObject("SELECT memo FROM post_report WHERE post_id=? AND reporter_id=?", String.class, id, me)).isEqualTo("광고예요");
        mvc.perform(get("/api/posts/{id}", id)).andExpect(status().isOk()); // 숨기지 않는다
        // 메모 없이도 된다. 다른 사람은 따로 신고할 수 있다.
        mvc.perform(report(id, "{\"reason\":\"ABUSE\"}").with(user("eng-third"))).andExpect(status().isCreated());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM post_report WHERE post_id=?", Long.class, id)).isEqualTo(2L);
    }

    @Test void 신고_중복은_409이고_본인_글은_403이다() throws Exception {
        long id = newPost(other, "PUBLIC"), mine = newPost(me, "PUBLIC");
        mvc.perform(report(id, "{\"reason\":\"SPAM\"}")).andExpect(status().isCreated());
        mvc.perform(report(id, "{\"reason\":\"OTHER\"}")).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_REPORTED"));
        mvc.perform(report(mine, "{\"reason\":\"SPAM\"}")).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CANNOT_REPORT_OWN_POST"));
        assertThat(db.queryForObject("SELECT COUNT(*) FROM post_report", Long.class)).isEqualTo(1L);
    }

    @Test void 신고_입력이_틀리면_400이고_없는_글은_404이다() throws Exception {
        long id = newPost(other, "PUBLIC");
        mvc.perform(report(id, "{\"reason\":\"BORING\"}")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REPORT_REASON"));
        mvc.perform(report(id, "{\"memo\":\"사유 없음\"}")).andExpect(status().isBadRequest());
        mvc.perform(report(id, "{\"reason\":\"SPAM\",\"memo\":\"" + "가".repeat(501) + "\"}")).andExpect(status().isBadRequest());
        mvc.perform(report(999999, "{\"reason\":\"SPAM\"}")).andExpect(status().isNotFound());
        mvc.perform(report(newPost(other, "PRIVATE"), "{\"reason\":\"SPAM\"}")).andExpect(status().isNotFound());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM post_report", Long.class)).isZero();
    }

    @Test void 비로그인은_좋아요_스크랩_신고가_401이다() throws Exception {
        long id = newPost(other, "PUBLIC");
        mvc.perform(act(post("/api/posts/{id}/like", id)).with(anonymous())).andExpect(status().isUnauthorized());
        mvc.perform(act(post("/api/posts/{id}/scrap", id)).with(anonymous())).andExpect(status().isUnauthorized());
        mvc.perform(report(id, "{\"reason\":\"SPAM\"}").with(anonymous())).andExpect(status().isUnauthorized());
    }

    @Test void 남의_비공개_글에는_좋아요_스크랩이_404이다() throws Exception {
        long hidden = newPost(other, "PRIVATE");
        mvc.perform(act(post("/api/posts/{id}/like", hidden))).andExpect(status().isNotFound());
        mvc.perform(act(post("/api/posts/{id}/scrap", hidden))).andExpect(status().isNotFound());
    }

    @Test void 탈퇴_회원의_글에도_참여할_수_있고_탈퇴_회원이_남긴_좋아요는_그대로다() throws Exception {
        long id = newPost(other, "PUBLIC");
        mvc.perform(act(post("/api/posts/{id}/like", id)).with(user("eng-third"))).andExpect(status().isOk());
        // 작성자 탈퇴(WithdrawalService 와 같은 users 갱신: 행은 남는다)와 좋아요 누른 회원 탈퇴
        db.update("UPDATE users SET status='WITHDRAWN', name='', nickname='탈퇴한 사용자', password_hash='' WHERE id IN (?, ?)", other, third);
        mvc.perform(get("/api/posts/{id}", id)).andExpect(status().isOk()).andExpect(jsonPath("$.author.withdrawn").value(true))
                .andExpect(jsonPath("$.likeCount").value(1));
        mvc.perform(act(post("/api/posts/{id}/like", id))).andExpect(jsonPath("$.likeCount").value(2));
        mvc.perform(report(id, "{\"reason\":\"SPAM\"}")).andExpect(status().isCreated());
    }

    @Test void 글을_지우면_좋아요_스크랩은_지워지고_신고_기록은_남는다() throws Exception {
        long id = newPost(me, "PUBLIC");
        mvc.perform(act(post("/api/posts/{id}/like", id)).with(user("eng-third"))).andExpect(status().isOk());
        mvc.perform(act(post("/api/posts/{id}/scrap", id)).with(user("eng-third"))).andExpect(status().isOk());
        mvc.perform(report(id, "{\"reason\":\"SPAM\"}").with(user("eng-third"))).andExpect(status().isCreated());
        mvc.perform(act(delete("/api/posts/{id}", id))).andExpect(status().isNoContent());
        for (String t : new String[] {"post_like", "post_scrap"})
            assertThat(db.queryForObject("SELECT COUNT(*) FROM " + t, Long.class)).isZero();
        assertThat(db.queryForObject("SELECT target_author_id FROM post_report WHERE post_id=?", Long.class, id)).isEqualTo(me);
    }

    // --- 목록 정렬 (12/22) ---

    /** day 는 12월의 날짜. likes·scraps 는 0~3 (회원 셋이 차례로 누른다). pinnedDay 가 있으면 그 날 고정한 글. */
    long sortPost(int day, int views, int likes, int scraps, Integer pinnedDay) {
        db.update("INSERT INTO post (author_id, board_type, title, body, anonymous, visibility, view_count, created_at, pinned_at)"
                + " VALUES (?, 'FREE', '제목', '본문', FALSE, 'PUBLIC', ?, ?, ?)", other, views,
                LocalDateTime.of(2026, 12, day, 9, 0), pinnedDay == null ? null : LocalDateTime.of(2026, 12, pinnedDay, 9, 0));
        long id = db.queryForObject("SELECT MAX(id) FROM post", Long.class);
        long[] users = { me, other, third };
        for (int i = 0; i < likes; i++) db.update("INSERT INTO post_like (post_id, user_id) VALUES (?, ?)", id, users[i]);
        for (int i = 0; i < scraps; i++) db.update("INSERT INTO post_scrap (post_id, user_id) VALUES (?, ?)", id, users[i]);
        return id;
    }

    /** 목록이 돌려준 글 id 순서. query 는 "sort=likes&size=3" 처럼 쓴다. */
    List<Long> listIds(String query) throws Exception {
        String res = mvc.perform(get("/api/posts?" + query).with(anonymous())).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        List<Long> ids = new ArrayList<>();
        json.readTree(res).get("content").forEach(item -> ids.add(item.get("id").asLong()));
        return ids;
    }

    static final List<String> SORTS = List.of("latest", "views", "likes", "scraps");

    @Test void 목록은_기본이_최신순이고_조회수_좋아요_스크랩순으로_바꿀_수_있다() throws Exception {
        long a = sortPost(1, 30, 1, 0, null);
        long b = sortPost(2, 10, 3, 1, null);
        long c = sortPost(3, 20, 0, 3, null);
        long d = sortPost(4, 0, 2, 2, null);
        assertThat(listIds("")).containsExactly(d, c, b, a);
        assertThat(listIds("sort=latest")).containsExactly(d, c, b, a);
        assertThat(listIds("sort=")).containsExactly(d, c, b, a);
        assertThat(listIds("sort=views")).containsExactly(a, c, b, d);
        assertThat(listIds("sort=likes")).containsExactly(b, d, a, c);
        assertThat(listIds("sort=scraps")).containsExactly(c, d, b, a);
    }

    @Test void 정렬_기준이_같으면_최신순이고_쓴_시각도_같으면_id_큰_글이_먼저다() throws Exception {
        long second = sortPost(2, 5, 1, 1, null);
        long oldest = sortPost(1, 5, 1, 1, null);
        long sameTimeSmallId = sortPost(3, 5, 1, 1, null);
        long sameTimeBigId = sortPost(3, 5, 1, 1, null);
        for (String sort : SORTS) {
            assertThat(listIds("sort=" + sort)).as(sort).containsExactly(sameTimeBigId, sameTimeSmallId, second, oldest);
        }
    }

    @Test void 상단_고정_글은_어떤_정렬이든_맨_위이고_나중에_고정한_글이_더_위다() throws Exception {
        long popular = sortPost(9, 100, 3, 3, null);
        long pinnedFirst = sortPost(1, 50, 2, 2, 10);
        long pinnedLater = sortPost(2, 0, 0, 0, 11);
        for (String sort : SORTS) {
            assertThat(listIds("sort=" + sort)).as(sort).containsExactly(pinnedLater, pinnedFirst, popular);
        }
    }

    @Test void 정렬해서_쪽을_나눠_받아도_겹치거나_빠지는_글이_없다() throws Exception {
        sortPost(1, 3, 0, 0, 20);
        sortPost(2, 7, 1, 0, null);
        sortPost(3, 0, 0, 1, null);
        for (int i = 0; i < 4; i++) sortPost(4, 0, 0, 0, null);
        for (String sort : SORTS) {
            List<Long> paged = new ArrayList<>();
            for (int page = 0; page < 3; page++) paged.addAll(listIds("sort=" + sort + "&size=3&page=" + page));
            assertThat(paged).as(sort).hasSize(7).doesNotHaveDuplicates().isEqualTo(listIds("sort=" + sort + "&size=50"));
        }
    }

    @Test void 모르는_정렬_값은_400_INVALID_SORT() throws Exception {
        for (String sort : List.of("popular", "VIEWS", "view_count", "latest;DROP TABLE post")) {
            mvc.perform(get("/api/posts").param("sort", sort).with(anonymous())).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("INVALID_SORT"))
                    .andExpect(jsonPath("$.message").value("sort 는 latest·views·likes·scraps 중 하나로 주세요."));
        }
    }
}
