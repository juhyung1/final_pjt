package com.ssafy.jobslab.domain.community;

import static org.assertj.core.api.Assertions.assertThat;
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
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** 댓글 답글(1단계)·삭제된 원댓글 자리·댓글 신고 (12/21). 로그인한 사람은 rep-me. */
@SpringBootTest @AutoConfigureMockMvc @ActiveProfiles("test") @Transactional
@WithMockUser(username = "rep-me")
class CommentReplyApiTest {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    long me, other, postId;

    MockHttpServletRequest realCsrf(MockHttpServletRequest request) {
        try {
            var token = mvc.perform(get("/api/health")).andReturn().getResponse().getCookie("XSRF-TOKEN");
            request.setCookies(token);
            request.addHeader("X-XSRF-TOKEN", token.getValue());
            return request;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    MockHttpServletRequestBuilder act(MockHttpServletRequestBuilder b) { return b.with(this::realCsrf); }

    ResultActions write(String login, long post, String body, Long parentId) throws Exception {
        String content = "{\"body\":\"" + body + "\"" + (parentId == null ? "" : ",\"parentId\":" + parentId) + "}";
        return mvc.perform(act(post("/api/posts/{id}/comments", post)).with(user(login))
                .contentType(MediaType.APPLICATION_JSON).content(content));
    }

    long id(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString()).get("id").asLong();
    }

    JsonNode list(long post) throws Exception {
        return json.readTree(mvc.perform(get("/api/posts/{id}/comments", post)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).get("content");
    }

    ResultActions report(long commentId, String login, String reason) throws Exception {
        return mvc.perform(act(post("/api/comments/{id}/report", commentId)).with(user(login))
                .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"" + reason + "\",\"memo\":\"메모\"}"));
    }

    long newPost(long authorId) {
        db.update("INSERT INTO post (author_id, board_type, title, body, anonymous, visibility) VALUES (?, 'FREE', '제목', '본문', FALSE, 'PUBLIC')", authorId);
        return db.queryForObject("SELECT MAX(id) FROM post", Long.class);
    }

    @BeforeEach void setup() {
        db.update("INSERT INTO users (login_id,password_hash,name,nickname) VALUES ('rep-me','x','a','나'),('rep-other','x','b','상대')");
        me = db.queryForObject("SELECT id FROM users WHERE login_id='rep-me'", Long.class);
        other = db.queryForObject("SELECT id FROM users WHERE login_id='rep-other'", Long.class);
        postId = newPost(other);
    }

    @Test void 답글의_답글은_원댓글에_달리고_목록은_원댓글_바로_뒤에_답글을_둔다() throws Exception {
        long root1 = id(write("rep-other", postId, "첫 댓글", null).andExpect(status().isCreated()));
        long root2 = id(write("rep-other", postId, "둘째 댓글", null));
        long reply = id(write("rep-me", postId, "답글", root1).andExpect(jsonPath("$.parentId").value(root1)));
        // 답글에 단 답글도 원댓글(root1)로 저장된다
        long nested = id(write("rep-other", postId, "답글의 답글", reply).andExpect(jsonPath("$.parentId").value(root1)));

        JsonNode content = list(postId);
        assertThat(content.size()).isEqualTo(4);
        assertThat(content.get(0).get("id").asLong()).isEqualTo(root1);
        assertThat(content.get(1).get("id").asLong()).isEqualTo(reply);
        assertThat(content.get(2).get("id").asLong()).isEqualTo(nested);
        assertThat(content.get(3).get("id").asLong()).isEqualTo(root2);
        assertThat(content.get(3).get("parentId").isNull()).isTrue();
        mvc.perform(get("/api/posts/{id}", postId)).andExpect(jsonPath("$.commentCount").value(4));
    }

    @Test void 답글에_단_답글만_상대_이름을_준다() throws Exception {
        long root = id(write("rep-other", postId, "원댓글", null).andExpect(jsonPath("$.replyTo").doesNotExist()));
        long reply = id(write("rep-me", postId, "답글", root).andExpect(jsonPath("$.replyTo").doesNotExist()));
        long nested = id(write("rep-other", postId, "답글의 답글", reply).andExpect(jsonPath("$.replyTo").value("나")));

        // 닉네임을 바꾸면 새 이름으로 보이고, 상대 답글이 지워지거나 내 답글을 고쳐도 남는다
        db.update("UPDATE users SET nickname='새이름' WHERE id=?", me);
        mvc.perform(act(delete("/api/comments/{id}", reply))).andExpect(status().isNoContent());
        mvc.perform(act(patch("/api/comments/{id}", nested)).with(user("rep-other")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"body\":\"고침\"}")).andExpect(jsonPath("$.replyTo").value("새이름"));
        db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", me);
        mvc.perform(get("/api/posts/{id}/comments", postId).with(user("rep-other")))
                .andExpect(jsonPath("$.content[1].replyTo").value("탈퇴한 사용자"));
    }

    @Test void 익명_글의_글쓴이에게_단_답글은_닉네임을_드러내지_않는다() throws Exception {
        db.update("UPDATE post SET anonymous=TRUE WHERE id=?", postId);
        long root = id(write("rep-me", postId, "원댓글", null));
        long byAuthor = id(write("rep-other", postId, "글쓴이 답글", root));
        String body = write("rep-me", postId, "글쓴이에게", byAuthor).andExpect(jsonPath("$.replyTo").value("익명"))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("상대");
    }

    @Test void 다른_글의_댓글이나_없는_댓글에는_답글을_달_수_없다() throws Exception {
        long otherPost = newPost(other);
        long elsewhere = id(write("rep-other", otherPost, "다른 글 댓글", null));
        write("rep-me", postId, "답글", elsewhere).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
        write("rep-me", postId, "답글", 999999L).andExpect(status().isNotFound());
    }

    @Test void 답글이_있는_원댓글을_지우면_삭제된_댓글로_남고_답글이_모두_지워지면_사라진다() throws Exception {
        long root = id(write("rep-me", postId, "지울 댓글", null));
        long reply = id(write("rep-other", postId, "답글", root));

        mvc.perform(act(delete("/api/comments/{id}", root))).andExpect(status().isNoContent());
        JsonNode first = list(postId).get(0);
        assertThat(first.get("deleted").asBoolean()).isTrue();
        assertThat(first.get("body").asText()).isEmpty();
        assertThat(first.get("author").isNull()).isTrue();
        assertThat(first.get("mine").asBoolean()).isFalse();
        // 쪽 계산용 행 수에는 들고, 다른 쪽을 보고 있어도 보이는 댓글 수에서는 빠진다
        mvc.perform(get("/api/posts/{id}/comments?page=1&size=1", postId)).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.visibleElements").value(1));
        // 글의 댓글 수에서 빠지고, 수정·다시 삭제·답글은 막힌다
        mvc.perform(get("/api/posts/{id}", postId)).andExpect(jsonPath("$.commentCount").value(1));
        mvc.perform(act(patch("/api/comments/{id}", root)).contentType(MediaType.APPLICATION_JSON).content("{\"body\":\"되살리기\"}"))
                .andExpect(status().isNotFound());
        mvc.perform(act(delete("/api/comments/{id}", root))).andExpect(status().isNotFound());
        write("rep-other", postId, "또 답글", root).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("COMMENT_DELETED"));
        // 남은 답글에 단 답글은 된다(원댓글이 지워져도 대화는 이어진다)
        long more = id(write("rep-me", postId, "답글에 답", reply).andExpect(status().isCreated()));

        mvc.perform(act(delete("/api/comments/{id}", reply)).with(user("rep-other"))).andExpect(status().isNoContent());
        assertThat(list(postId).size()).isEqualTo(2);
        mvc.perform(act(delete("/api/comments/{id}", more))).andExpect(status().isNoContent());
        // 답글이 하나도 남지 않으면 삭제된 원댓글 행도 지운다
        assertThat(db.queryForObject("SELECT COUNT(*) FROM comment WHERE post_id=?", Long.class, postId)).isZero();
    }

    @Test void 답글이_없는_원댓글은_바로_지워진다() throws Exception {
        long root = id(write("rep-me", postId, "혼자인 댓글", null));
        mvc.perform(act(delete("/api/comments/{id}", root))).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM comment WHERE id=?", Long.class, root)).isZero();
    }

    @Test void 댓글_신고는_한_번만_되고_내_댓글과_삭제된_댓글은_신고할_수_없다() throws Exception {
        long theirs = id(write("rep-other", postId, "남의 댓글", null));
        long mine = id(write("rep-me", postId, "내 답글", theirs));

        report(theirs, "rep-me", "SPAM").andExpect(status().isCreated()).andExpect(jsonPath("$.reported").value(true));
        assertThat(db.queryForObject("SELECT memo FROM comment_report WHERE comment_id=? AND reporter_id=?", String.class, theirs, me))
                .isEqualTo("메모");
        report(theirs, "rep-me", "SPAM").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_REPORTED"));
        report(mine, "rep-me", "SPAM").andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("CANNOT_REPORT_OWN_COMMENT"));
        report(mine, "rep-other", "NOPE").andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_REPORT_REASON"));
        report(999999L, "rep-me", "SPAM").andExpect(status().isNotFound());

        // 답글이 남은 원댓글을 지우면 자리만 남고, 그 자리는 신고할 수 없다
        mvc.perform(act(delete("/api/comments/{id}", theirs)).with(user("rep-other"))).andExpect(status().isNoContent());
        report(theirs, "rep-me", "ABUSE").andExpect(status().isNotFound());
    }

    @Test void 남의_비공개_글의_댓글을_신고하면_없는_댓글과_같은_오류다() throws Exception {
        long hidden = id(write("rep-other", postId, "비공개 글의 댓글", null));
        db.update("UPDATE post SET visibility='PRIVATE', author_id=? WHERE id=?", other, postId);
        report(hidden, "rep-me", "SPAM").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
        report(999999L, "rep-me", "SPAM").andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("COMMENT_NOT_FOUND"));
    }

    @Test void 신고된_댓글과_답글이_있는_글을_지워도_신고_기록은_남는다() throws Exception {
        long root = id(write("rep-other", postId, "원댓글", null));
        long reply = id(write("rep-me", postId, "답글", root));
        report(root, "rep-me", "SPAM").andExpect(status().isCreated());
        report(reply, "rep-other", "SPAM").andExpect(status().isCreated());

        mvc.perform(act(delete("/api/posts/{id}", postId)).with(user("rep-other"))).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM comment WHERE post_id=?", Long.class, postId)).isZero();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM comment_report WHERE comment_id IN (?, ?)", Long.class, root, reply)).isEqualTo(2L);
        // 지워진 뒤에도 누가 신고당했는지 남는다
        assertThat(db.queryForObject("SELECT target_author_id FROM comment_report WHERE comment_id=?", Long.class, root)).isEqualTo(other);
        assertThat(db.queryForObject("SELECT target_author_id FROM comment_report WHERE comment_id=?", Long.class, reply)).isEqualTo(me);
    }

    @Test void 신고된_답글을_지워도_신고_기록은_남는다() throws Exception {
        long root = id(write("rep-other", postId, "원댓글", null));
        long reply = id(write("rep-me", postId, "답글", root));
        report(reply, "rep-other", "SPAM").andExpect(status().isCreated());

        mvc.perform(act(delete("/api/comments/{id}", reply))).andExpect(status().isNoContent());
        assertThat(db.queryForObject("SELECT COUNT(*) FROM comment_report WHERE comment_id=?", Long.class, reply)).isEqualTo(1L);
    }
}
