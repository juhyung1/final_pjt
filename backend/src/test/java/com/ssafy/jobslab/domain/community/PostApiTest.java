package com.ssafy.jobslab.domain.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.anonymous;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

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

/** F1314·F1315 게시판·댓글 (W3-02). */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "post-me")
class PostApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    long me, other, mentor, roleId, otherRoleId;

    // FollowApiTest 와 같은 이유로 csrf() 대신 실제 쿠키·헤더를 쓴다.
    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder b, String content) {
        return b.contentType(MediaType.APPLICATION_JSON).content(content).with(this::realCsrf);
    }

    String postJson(String boardType, Long jobRoleId, Long experimentId, String title, String text, boolean anonymous) {
        var map = new java.util.LinkedHashMap<String, Object>();
        map.put("boardType", boardType); map.put("jobRoleId", jobRoleId); map.put("experimentId", experimentId);
        map.put("title", title); map.put("body", text); map.put("anonymous", anonymous);
        return json.writeValueAsString(map);
    }

    long create(String content) throws Exception {
        String res = mvc.perform(body(post("/api/posts"), content)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(res).get("id").asLong();
    }

    long experiment(long owner, String status) {
        db.update("INSERT INTO experiment (owner_id, job_role_id, task, budget_minutes, status) VALUES (?, ?, '할 일', 30, ?)", owner, roleId, status);
        return db.queryForObject("SELECT MAX(id) FROM experiment", Long.class);
    }

    @BeforeEach void users() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('post-me','x','a','나'),('post-other','x','b','상대')");
        db.update("INSERT INTO users (login_id,password_hash,name,nickname,role) VALUES ('post-mentor','x','c','멘토님','MENTOR')");
        me = db.queryForObject("SELECT id FROM users WHERE login_id='post-me'", Long.class);
        other = db.queryForObject("SELECT id FROM users WHERE login_id='post-other'", Long.class);
        mentor = db.queryForObject("SELECT id FROM users WHERE login_id='post-mentor'", Long.class);
        roleId = db.queryForObject("SELECT MIN(id) FROM job_role", Long.class);
        otherRoleId = db.queryForObject("SELECT MAX(id) FROM job_role", Long.class);
    }

    @Test void 작성_상세_목록은_비로그인도_본다() throws Exception {
        long id = create(postJson("REVIEW", roleId, null, "  첫 후기  ", "본문", false));
        mvc.perform(get("/api/posts/{id}", id).with(anonymous())).andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("첫 후기"))
                .andExpect(jsonPath("$.boardType").value("REVIEW"))
                .andExpect(jsonPath("$.jobRoleName").isNotEmpty())
                .andExpect(jsonPath("$.author.id").value(me))
                .andExpect(jsonPath("$.author.nickname").value("나"))
                .andExpect(jsonPath("$.author.mentor").value(false))
                .andExpect(jsonPath("$.mine").value(false));
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.mine").value(true));
        mvc.perform(get("/api/posts").with(anonymous())).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].commentCount").value(0))
                .andExpect(jsonPath("$.content[0]", not(hasKey("body"))));
        mvc.perform(get("/api/posts/{id}/comments", id).with(anonymous())).andExpect(status().isOk());
        mvc.perform(get("/api/posts/{id}", 999_999).with(anonymous())).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("POST_NOT_FOUND"));
    }

    @Test void 작성은_로그인과_CSRF가_필요하다() throws Exception {
        String content = postJson("FREE", null, null, "제목", "본문", false);
        mvc.perform(body(post("/api/posts"), content).with(anonymous())).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/posts").contentType(MediaType.APPLICATION_JSON).content(content)).andExpect(status().isForbidden());
        mvc.perform(post("/api/posts/{id}/comments", 1).contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"x\"}"))
                .andExpect(status().isForbidden());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM post", Long.class)).isZero();
    }

    @Test void 입력_규칙() throws Exception {
        mvc.perform(body(post("/api/posts"), postJson("NOTICE", null, null, "제목", "본문", false)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_BOARD_TYPE"));
        mvc.perform(body(post("/api/posts"), postJson("FREE", 999_999L, null, "제목", "본문", false)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("JOB_ROLE_NOT_FOUND"));
        mvc.perform(body(post("/api/posts"), postJson("FREE", null, null, " ", "본문", false)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));
        mvc.perform(body(post("/api/posts"), postJson("FREE", null, null, "가".repeat(101), "본문", false)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/posts").param("boardType", "NOTICE")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/posts").param("size", "51")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAGE"));
        mvc.perform(get("/api/posts").param("keyword", "가".repeat(51))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_KEYWORD"));
    }

    @Test void 직무_없이도_후기를_올리고_직무_무관만_거를_수_있다() throws Exception {
        long noRole = create(postJson("REVIEW", null, null, "직무 무관 후기", "본문", false));
        long withRole = create(postJson("REVIEW", roleId, null, "직무 있는 후기", "본문", false));
        mvc.perform(get("/api/posts/{id}", noRole)).andExpect(status().isOk())
                .andExpect(jsonPath("$.jobRoleId").doesNotExist());
        mvc.perform(get("/api/posts").param("boardType", "REVIEW").param("noJobRole", "true"))
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(noRole));
        mvc.perform(get("/api/posts").param("boardType", "REVIEW").param("jobRoleId", String.valueOf(roleId)))
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(withRole));
        mvc.perform(get("/api/posts").param("boardType", "REVIEW")).andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test void 팀_모집_글은_직무_없이_올리고_목록에서_따로_거르며_익명을_받지_않는다() throws Exception {
        long recruit = create(postJson("TEAM_RECRUIT", null, null, "같이 실험할 분", "본문", true));
        long free = create(postJson("FREE", null, null, "자유 글", "본문", false));
        mvc.perform(get("/api/posts/{id}", recruit)).andExpect(status().isOk())
                .andExpect(jsonPath("$.boardType").value("TEAM_RECRUIT")).andExpect(jsonPath("$.jobRoleId").doesNotExist())
                .andExpect(jsonPath("$.anonymous").value(false)).andExpect(jsonPath("$.author.nickname").exists());
        mvc.perform(get("/api/posts").param("boardType", "TEAM_RECRUIT"))
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(recruit));
        mvc.perform(get("/api/posts").param("boardType", "FREE"))
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].id").value(free));
        mvc.perform(get("/api/posts")).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(body(post("/api/posts"), postJson("TEAM_RECRUIT_X", null, null, "제목", "본문", false)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_BOARD_TYPE"));
    }

    @Test void 실험은_내_완료된_실험만_연결한다() throws Exception {
        long done = experiment(me, "COMPLETED");
        long running = experiment(me, "IN_PROGRESS");
        long others = experiment(other, "COMPLETED");
        mvc.perform(body(post("/api/posts"), postJson("REVIEW", roleId, running, "t", "b", false)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_COMPLETED"));
        mvc.perform(body(post("/api/posts"), postJson("REVIEW", roleId, others, "t", "b", false)))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("EXPERIMENT_NOT_FOUND"));
        long id = create(postJson("REVIEW", roleId, done, "t", "b", false));
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.experimentId").value(done));

        // 글이 실험을 참조하는 동안은 실험 삭제가 409, 글을 지우면 실험을 지울 수 있다.
        mvc.perform(delete("/api/experiments/{id}", done).with(this::realCsrf)).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXPERIMENT_REFERENCED"));
        mvc.perform(delete("/api/posts/{id}", id).with(this::realCsrf)).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM experiment WHERE id = ?", Long.class, done)).isOne();
        mvc.perform(delete("/api/experiments/{id}", done).with(this::realCsrf)).andExpect(status().isNoContent());
    }

    @Test void 남의_글과_댓글은_고치거나_지울_수_없다() throws Exception {
        long id = create(postJson("FREE", null, null, "내 글", "본문", false));
        String commentRes = mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"내 댓글\"}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long commentId = json.readTree(commentRes).get("id").asLong();

        String edit = postJson("FREE", null, null, "바꿈", "본문", false);
        mvc.perform(body(patch("/api/posts/{id}", id), edit).with(user("post-other"))).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("NOT_AUTHOR"));
        mvc.perform(delete("/api/posts/{id}", id).with(user("post-other")).with(this::realCsrf)).andExpect(status().isForbidden());
        mvc.perform(body(patch("/api/comments/{id}", commentId), "{\"body\":\"x\"}").with(user("post-other")))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("NOT_AUTHOR"));
        mvc.perform(delete("/api/comments/{id}", commentId).with(user("post-other")).with(this::realCsrf)).andExpect(status().isForbidden());
        // 남의 글이면 입력이 틀려도 403 이 먼저다.
        mvc.perform(body(patch("/api/posts/{id}", id), postJson("REVIEW", null, null, "t", "b", false)).with(user("post-other")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.title").value("내 글"));

        mvc.perform(body(patch("/api/posts/{id}", id), postJson("REVIEW", roleId, null, "바꿈", "새 본문", true)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("바꿈"))
                .andExpect(jsonPath("$.boardType").value("REVIEW")).andExpect(jsonPath("$.anonymous").value(true));
        mvc.perform(body(patch("/api/posts/{id}", 999_999), edit)).andExpect(status().isNotFound());
        mvc.perform(body(patch("/api/comments/{id}", commentId), "{\"body\":\"고친 댓글\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.body").value("고친 댓글")).andExpect(jsonPath("$.mine").value(true));
        mvc.perform(delete("/api/comments/{id}", commentId).with(this::realCsrf)).andExpect(status().isNoContent());
        mvc.perform(delete("/api/comments/{id}", commentId).with(this::realCsrf)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
    }

    @Test void 익명_글은_서버가_작성자를_뺀다() throws Exception {
        long id = create(postJson("MENTOR_QA", null, null, "익명 질문", "본문", true));
        String detail = mvc.perform(get("/api/posts/{id}", id).with(anonymous())).andExpect(status().isOk())
                .andExpect(jsonPath("$.anonymous").value(true))
                .andExpect(jsonPath("$.author").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        // 응답 어디에도 작성자 닉네임·id 가 없어야 한다 (프론트가 숨기는 게 아니라 서버가 보내지 않는다).
        assertThat(detail).doesNotContain("\"나\"").doesNotContain("post-me");
        String list = mvc.perform(get("/api/posts").param("boardType", "MENTOR_QA").with(anonymous()))
                .andExpect(jsonPath("$.content[0].author").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        assertThat(list).doesNotContain("\"나\"");
        // 작성자 본인은 수정·삭제 버튼을 보도록 mine 만 true.
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.mine").value(true)).andExpect(jsonPath("$.author").doesNotExist());
    }

    @Test void 익명_글에_글쓴이가_단_댓글은_작성자를_뺀다() throws Exception {
        long id = create(postJson("FREE", null, null, "익명 글", "본문", true));
        // 글쓴이(나)의 댓글: 작성 응답·수정 응답·목록 모두 작성자가 없고, 본인에게는 mine 만 true.
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"글쓴이 댓글\"}")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.author").doesNotExist()).andExpect(jsonPath("$.anonymousPostAuthor").value(true))
                .andExpect(jsonPath("$.mine").value(true));
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"남의 댓글\"}").with(user("post-other")))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.author.nickname").value("상대"))
                .andExpect(jsonPath("$.anonymousPostAuthor").value(false));
        long authorComment = db.queryForObject("SELECT id FROM comment WHERE post_id = ? AND author_id = ?", Long.class, id, me);
        mvc.perform(body(patch("/api/comments/{id}", authorComment), "{\"body\":\"고침\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.author").doesNotExist())
                .andExpect(jsonPath("$.anonymousPostAuthor").value(true));

        // 다른 사람·비로그인이 보는 목록에는 글쓴이의 닉네임·id 가 없다. 다른 댓글 작성자는 그대로 보인다.
        for (var viewer : new org.springframework.test.web.servlet.request.RequestPostProcessor[] { anonymous(), user("post-other") }) {
            String list = mvc.perform(get("/api/posts/{id}/comments", id).with(viewer)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.content[0].author").doesNotExist())
                    .andExpect(jsonPath("$.content[0].anonymousPostAuthor").value(true))
                    .andExpect(jsonPath("$.content[0].mine").value(false))
                    .andExpect(jsonPath("$.content[1].author.nickname").value("상대"))
                    .andExpect(jsonPath("$.content[1].anonymousPostAuthor").value(false))
                    .andReturn().getResponse().getContentAsString();
            assertThat(list).doesNotContain("\"나\"").doesNotContain("post-me").doesNotContain("\"authorId\":" + me);
        }
        // 본인이 보는 목록: 작성자는 없지만 mine 이라 수정·삭제 버튼은 보인다.
        mvc.perform(get("/api/posts/{id}/comments", id)).andExpect(jsonPath("$.content[0].author").doesNotExist())
                .andExpect(jsonPath("$.content[0].mine").value(true));

        // 글을 공개로 바꾸면 같은 댓글에 작성자가 드러난다 (익명 여부는 글의 현재 값을 따른다).
        mvc.perform(body(patch("/api/posts/{id}", id), postJson("FREE", null, null, "익명 글", "본문", false))).andExpect(status().isOk());
        mvc.perform(get("/api/posts/{id}/comments", id).with(anonymous()))
                .andExpect(jsonPath("$.content[0].author.nickname").value("나"))
                .andExpect(jsonPath("$.content[0].anonymousPostAuthor").value(false));
    }

    @Test void 익명이_아닌_글의_글쓴이_댓글은_작성자를_보인다() throws Exception {
        long id = create(postJson("FREE", null, null, "공개 글", "본문", false));
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"글쓴이 댓글\"}")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.author.nickname").value("나"));
        mvc.perform(get("/api/posts/{id}/comments", id).with(anonymous()))
                .andExpect(jsonPath("$.content[0].author.nickname").value("나"))
                .andExpect(jsonPath("$.content[0].author.id").value(me))
                .andExpect(jsonPath("$.content[0].anonymousPostAuthor").value(false));
    }

    @Test void 멘토_배지와_탈퇴한_작성자() throws Exception {
        // 작성자는 JdbcTemplate 로 바꾸지 않고 멘토 계정으로 쓴다. 테스트 전체가 한 트랜잭션이라
        // MyBatis 1차 캐시가 앞서 읽은 글 행을 다시 돌려줄 수 있기 때문이다 (실제 요청은 요청마다 트랜잭션이 따로다).
        String res = mvc.perform(body(post("/api/posts"), postJson("MENTOR_QA", null, null, "멘토 답", "본문", false))
                .with(user("post-mentor"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        long mentorPost = json.readTree(res).get("id").asLong();
        mvc.perform(get("/api/posts/{id}", mentorPost)).andExpect(jsonPath("$.author.mentor").value(true))
                .andExpect(jsonPath("$.author.nickname").value("멘토님"));

        long id = create(postJson("FREE", null, null, "곧 탈퇴", "본문", false));
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"댓글\"}").with(user("post-other")))
                .andExpect(status().isCreated());
        // WithdrawalService 와 같은 모양으로 탈퇴 처리한다 (글·댓글은 남는다).
        db.update("UPDATE users SET status='WITHDRAWN', name='', nickname='탈퇴한 사용자', password_hash='' WHERE id IN (?, ?)", me, other);
        mvc.perform(get("/api/posts/{id}", id).with(anonymous())).andExpect(status().isOk())
                .andExpect(jsonPath("$.author.id").doesNotExist())
                .andExpect(jsonPath("$.author.nickname").value("탈퇴한 사용자"))
                .andExpect(jsonPath("$.author.withdrawn").value(true));
        mvc.perform(get("/api/posts/{id}/comments", id).with(anonymous()))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].author.id").doesNotExist())
                .andExpect(jsonPath("$.content[0].author.withdrawn").value(true));
    }

    @Test void 비공개_글은_작성자에게만_보인다() throws Exception {
        // 공개 프로필(UserController)이 visibility='PUBLIC' 만 보이므로 게시판도 같은 경계를 지킨다.
        db.update("INSERT INTO post (author_id, board_type, title, body, visibility) VALUES (?, 'FREE', '비공개 글', '본문', 'PRIVATE')", me);
        long id = db.queryForObject("SELECT MAX(id) FROM post", Long.class);
        mvc.perform(get("/api/posts").with(anonymous())).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/posts")).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/posts/{id}", id).with(anonymous())).andExpect(status().isNotFound());
        mvc.perform(get("/api/posts/{id}", id).with(user("post-other"))).andExpect(status().isNotFound());
        mvc.perform(get("/api/posts/{id}/comments", id).with(anonymous())).andExpect(status().isNotFound());
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"x\"}").with(user("post-other")))
                .andExpect(status().isNotFound());
        mvc.perform(delete("/api/posts/{id}", id).with(user("post-other")).with(this::realCsrf)).andExpect(status().isNotFound());
        mvc.perform(get("/api/posts/{id}", id)).andExpect(status().isOk()).andExpect(jsonPath("$.mine").value(true));
    }

    @Test void 검색_필터와_페이지() throws Exception {
        create(postJson("REVIEW", roleId, null, "백엔드 실험 후기", "API 를 만들었다", false));
        create(postJson("REVIEW", otherRoleId, null, "다른 직무 후기", "화면을 만들었다", false));
        create(postJson("FREE", null, null, "잡담", "100% 진심_이다", false));

        mvc.perform(get("/api/posts").param("boardType", "REVIEW")).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/posts").param("boardType", "REVIEW").param("jobRoleId", String.valueOf(roleId)))
                .andExpect(jsonPath("$.totalElements").value(1)).andExpect(jsonPath("$.content[0].title").value("백엔드 실험 후기"));
        mvc.perform(get("/api/posts").param("keyword", " 화면 ")).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].title").value("다른 직무 후기"));
        mvc.perform(get("/api/posts").param("keyword", "후기")).andExpect(jsonPath("$.totalElements").value(2));
        // 검색 범위: 기본은 제목+본문, title 이면 제목만, body 면 본문만. 모르는 값은 400.
        mvc.perform(get("/api/posts").param("keyword", "만들었다")).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/posts").param("keyword", "만들었다").param("searchIn", "title_body")).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/posts").param("keyword", "만들었다").param("searchIn", "title")).andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.content.length()").value(0));
        mvc.perform(get("/api/posts").param("keyword", "후기").param("searchIn", "title")).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/posts").param("keyword", "만들었다").param("searchIn", "body")).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content.length()").value(2));
        mvc.perform(get("/api/posts").param("keyword", "후기").param("searchIn", "body")).andExpect(jsonPath("$.totalElements").value(0))
                .andExpect(jsonPath("$.content.length()").value(0));
        mvc.perform(get("/api/posts").param("keyword", "후기").param("searchIn", "comment")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SEARCH_IN"));
        // %·_ 는 글자 그대로 찾는다.
        mvc.perform(get("/api/posts").param("keyword", "0%")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/posts").param("keyword", "%")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/posts").param("keyword", "_")).andExpect(jsonPath("$.totalElements").value(1));
        // 최신순, 페이지
        mvc.perform(get("/api/posts").param("size", "2")).andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.content.length()").value(2)).andExpect(jsonPath("$.content[0].title").value("잡담"));
        mvc.perform(get("/api/posts").param("size", "2").param("page", "1")).andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].title").value("백엔드 실험 후기"));
    }

    @Test void 댓글과_글_삭제() throws Exception {
        long id = create(postJson("FREE", null, null, "글", "본문", false));
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"첫째\"}")).andExpect(status().isCreated())
                .andExpect(header().exists("Location")).andExpect(jsonPath("$.author.nickname").value("나"));
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\"둘째\"}").with(user("post-other")))
                .andExpect(status().isCreated());
        mvc.perform(body(post("/api/posts/{id}/comments", id), "{\"body\":\" \"}")).andExpect(status().isBadRequest());
        mvc.perform(body(post("/api/posts/{id}/comments", 999_999), "{\"body\":\"x\"}")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("POST_NOT_FOUND"));

        mvc.perform(get("/api/posts/{id}/comments", id)).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].body").value("첫째")).andExpect(jsonPath("$.content[0].mine").value(true))
                .andExpect(jsonPath("$.content[1].mine").value(false));
        mvc.perform(get("/api/posts")).andExpect(jsonPath("$.content[0].commentCount").value(2));
        mvc.perform(get("/api/posts/{id}", id)).andExpect(jsonPath("$.commentCount").value(2));

        // 남의 댓글이 달린 글도 작성자는 지울 수 있고, 댓글도 함께 지워진다.
        mvc.perform(delete("/api/posts/{id}", id).with(this::realCsrf)).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM comment WHERE post_id = ?", Long.class, id)).isZero();
        mvc.perform(get("/api/posts/{id}", id)).andExpect(status().isNotFound());
        mvc.perform(get("/api/posts/{id}/comments", id)).andExpect(status().isNotFound());
    }

    // 12/21 QA: 운영자는 글을 상단에 고정한다. 고정 글은 같은 조건의 목록 맨 위에 오고, pinned 를 빼고 고치면 상태가 그대로다.
    @Test void 운영자만_글을_상단에_고정하고_고정_글이_목록_맨_위에_온다() throws Exception {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname,role) VALUES ('post-admin','x','d','운영자','ADMIN')");
        var admin = user("post-admin").roles("ADMIN");
        String pinOn = postJson("FREE", null, null, "공지", "본문", false).replace("}", ",\"pinned\":true}");
        String pinOff = postJson("FREE", null, null, "공지", "본문", false).replace("}", ",\"pinned\":false}");
        String keep = postJson("FREE", null, null, "공지 고침", "본문", false);

        mvc.perform(body(post("/api/posts"), pinOn)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PIN_ADMIN_ONLY"));
        long mine = create(postJson("FREE", null, null, "내 글", "본문", false));
        mvc.perform(body(patch("/api/posts/{id}", mine), pinOn)).andExpect(status().isForbidden());

        String res = mvc.perform(body(post("/api/posts"), pinOn).with(admin)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.pinned").value(true)).andReturn().getResponse().getContentAsString();
        long notice = json.readTree(res).get("id").asLong();
        long newer = create(postJson("FREE", null, null, "새 글", "본문", false));
        mvc.perform(get("/api/posts").param("boardType", "FREE"))
                .andExpect(jsonPath("$.content[0].id").value(notice)).andExpect(jsonPath("$.content[0].pinned").value(true))
                .andExpect(jsonPath("$.content[1].id").value(newer)).andExpect(jsonPath("$.content[1].pinned").value(false));
        // 다른 게시판 목록에는 올라오지 않는다
        mvc.perform(get("/api/posts").param("boardType", "REVIEW")).andExpect(jsonPath("$.totalElements").value(0));

        mvc.perform(body(patch("/api/posts/{id}", notice), keep).with(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pinned").value(true));
        mvc.perform(get("/api/posts/{id}", notice)).andExpect(jsonPath("$.pinned").value(true));
        mvc.perform(body(patch("/api/posts/{id}", notice), pinOff).with(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$.pinned").value(false));
        mvc.perform(get("/api/posts").param("boardType", "FREE")).andExpect(jsonPath("$.content[0].id").value(newer));
    }
}
