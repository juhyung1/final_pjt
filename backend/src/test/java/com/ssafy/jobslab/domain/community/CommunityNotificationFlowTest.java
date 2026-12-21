package com.ssafy.jobslab.domain.community;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

import com.ssafy.jobslab.domain.community.dto.PostDtos.PostRequest;
import com.ssafy.jobslab.domain.community.service.PostService;
import com.ssafy.jobslab.domain.notification.NotificationType;
import com.ssafy.jobslab.domain.notification.event.PostCommentedEvent;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 팔로우·댓글 알림 이벤트 연결 (WD-06 후속): 실제 서비스 → 이벤트 → AFTER_COMMIT 리스너 → notification 행까지 본다.
 * AFTER_COMMIT 은 진짜 커밋이 있어야 실행되므로 @Transactional 을 붙이지 않는다. 행은 매번 새로 만든 회원 id 로만 센다.
 */
@SpringBootTest
@ActiveProfiles("test")
class CommunityNotificationFlowTest {
    @Autowired JdbcTemplate db;
    @Autowired FollowController follows;
    @Autowired PostService posts;
    @Autowired PasswordEncoder encoder;
    @Autowired TransactionTemplate tx;
    @Autowired ApplicationEventPublisher events;

    record Member(long id, Authentication auth) {}

    final List<Long> created = new ArrayList<>();

    /** 커밋된 행이 남으면 게시글·회원 수를 전역으로 세는 다른 테스트가 깨질 수 있다. 이 테스트가 만든 회원의 행을 모두 지운다. */
    @AfterEach void cleanup() {
        for (long id : created) {
            db.update("DELETE FROM notification WHERE user_id=? OR actor_id=?", id, id);
            // 답글이 원댓글을 가리키므로(FK) 답글부터 지운다
            db.update("DELETE FROM comment WHERE parent_id IS NOT NULL AND (author_id=? OR post_id IN (SELECT id FROM post WHERE author_id=?))", id, id);
            db.update("DELETE FROM comment WHERE author_id=? OR post_id IN (SELECT id FROM post WHERE author_id=?)", id, id);
            db.update("DELETE FROM post WHERE author_id=?", id);
            db.update("DELETE FROM follow WHERE follower_id=? OR followee_id=?", id, id);
            db.update("DELETE FROM users WHERE id=?", id);
        }
        created.clear();
    }

    Member member() {
        String login = "wd06-community-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nick");
        long id = db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
        created.add(id);
        return new Member(id, UsernamePasswordAuthenticationToken.authenticated(login, null, List.of()));
    }

    int received(long userId, NotificationType type) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type=?", Integer.class, userId, type.name());
    }

    long post(Member author) {
        return posts.create(author.id(), new PostRequest("FREE", null, null, "알림 글", "본문", false)).id();
    }

    // ---- 팔로우 ----

    @Test void 팔로우하면_팔로우_당한_사람에게_FOLLOWED_알림이_한_건_생긴다() {
        Member follower = member(), followee = member();

        follows.follow(follower.auth(), followee.id());

        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isEqualTo(1);
        var row = db.queryForMap("SELECT target_type,target_id,actor_id FROM notification WHERE user_id=? AND type='FOLLOWED'", followee.id());
        assertThat(row.get("target_type")).isEqualTo("USER");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(follower.id());
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(follower.id());
        assertThat(received(follower.id(), NotificationType.FOLLOWED)).isZero();
    }

    @Test void 이미_팔로우_중이면_409이고_알림이_늘지_않는다() {
        Member follower = member(), followee = member();
        follows.follow(follower.auth(), followee.id());

        assertThatThrownBy(() -> follows.follow(follower.auth(), followee.id())).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT));

        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isEqualTo(1);
    }

    @Test void 팔로우를_취소해도_알림은_추가되지_않는다() {
        Member follower = member(), followee = member();
        follows.follow(follower.auth(), followee.id());

        follows.unfollow(follower.auth(), followee.id());

        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isEqualTo(1);
        assertThat(received(follower.id(), NotificationType.FOLLOWED)).isZero();
    }

    @Test void 팔로우를_취소했다가_다시_해도_FOLLOWED_알림은_한_건이다() {
        Member follower = member(), followee = member();

        follows.follow(follower.auth(), followee.id());
        follows.unfollow(follower.auth(), followee.id());
        follows.follow(follower.auth(), followee.id());

        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT dedupe_key FROM notification WHERE user_id=? AND type='FOLLOWED'", String.class, followee.id()))
                .isEqualTo("FOLLOWED:" + follower.id() + ":" + followee.id());
    }

    @Test void 다른_사람이_팔로우하면_따로_알림이_가고_지워진_알림은_다시_팔로우하면_다시_간다() {
        Member follower = member(), other = member(), followee = member();
        follows.follow(follower.auth(), followee.id());
        follows.follow(other.auth(), followee.id());
        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isEqualTo(2);

        // 90일 정리처럼 이전 알림이 지워진 뒤에는 같은 팔로워가 다시 팔로우하면 알림이 새로 간다.
        db.update("DELETE FROM notification WHERE user_id=? AND actor_id=?", followee.id(), follower.id());
        follows.unfollow(follower.auth(), followee.id());
        follows.follow(follower.auth(), followee.id());

        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isEqualTo(2);
    }

    @Test void 팔로우가_롤백되면_알림이_없다() {
        Member follower = member(), followee = member();

        tx.executeWithoutResult(status -> {
            follows.follow(follower.auth(), followee.id());
            status.setRollbackOnly();
        });

        assertThat(received(followee.id(), NotificationType.FOLLOWED)).isZero();
    }

    // ---- 댓글 ----

    @Test void 남의_글에_댓글을_달면_글_작성자에게_POST_COMMENT_알림이_한_건_생긴다() {
        Member author = member(), commenter = member();
        long postId = post(author);

        long commentId = posts.addComment(commenter.id(), postId, "댓글이에요").id();

        assertThat(received(author.id(), NotificationType.POST_COMMENT)).isEqualTo(1);
        var row = db.queryForMap("SELECT target_type,target_id,actor_id FROM notification WHERE user_id=? AND type='POST_COMMENT'", author.id());
        assertThat(row.get("target_type")).isEqualTo("POST");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(postId);
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(commenter.id());
        assertThat(commentId).isPositive();
        assertThat(received(commenter.id(), NotificationType.POST_COMMENT)).isZero();
    }

    @Test void 내_글에_내가_댓글을_달면_알림이_없다() {
        Member author = member();
        long postId = post(author);

        posts.addComment(author.id(), postId, "내 글에 내가 쓴 댓글");

        assertThat(received(author.id(), NotificationType.POST_COMMENT)).isZero();
    }

    @Test void 없는_글에_댓글을_달려다_404면_알림이_없다() {
        Member author = member(), commenter = member();
        long postId = post(author);
        posts.delete(author.id(), postId);

        assertThatThrownBy(() -> posts.addComment(commenter.id(), postId, "늦었어요")).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        assertThat(received(author.id(), NotificationType.POST_COMMENT)).isZero();
    }

    // ---- 답글 ----

    @Test void 답글을_달면_원댓글_작성자는_COMMENT_REPLIED_글_작성자는_POST_COMMENT_를_받는다() {
        Member author = member(), commenter = member(), replier = member();
        long postId = post(author);
        long rootId = posts.addComment(commenter.id(), postId, "원댓글").id();

        posts.addComment(replier.id(), postId, "답글", rootId);

        assertThat(received(commenter.id(), NotificationType.COMMENT_REPLIED)).isEqualTo(1);
        var row = db.queryForMap("SELECT target_type,target_id,actor_id FROM notification WHERE user_id=? AND type='COMMENT_REPLIED'", commenter.id());
        assertThat(row.get("target_type")).isEqualTo("POST");
        assertThat(((Number) row.get("target_id")).longValue()).isEqualTo(postId);
        assertThat(((Number) row.get("actor_id")).longValue()).isEqualTo(replier.id());
        // 글 작성자는 원댓글 때 1건 + 답글 때 1건
        assertThat(received(author.id(), NotificationType.POST_COMMENT)).isEqualTo(2);
    }

    @Test void 원댓글_작성자가_글_작성자면_답글_알림_하나만_받는다() {
        Member author = member(), replier = member();
        long postId = post(author);
        long rootId = posts.addComment(author.id(), postId, "글쓴이 댓글").id();

        posts.addComment(replier.id(), postId, "답글", rootId);

        assertThat(received(author.id(), NotificationType.COMMENT_REPLIED)).isEqualTo(1);
        assertThat(received(author.id(), NotificationType.POST_COMMENT)).isZero();
    }

    @Test void 내_댓글에_내가_답글을_달면_답글_알림이_없다() {
        Member author = member(), commenter = member();
        long postId = post(author);
        long rootId = posts.addComment(commenter.id(), postId, "원댓글").id();

        posts.addComment(commenter.id(), postId, "내가 단 답글", rootId);

        assertThat(received(commenter.id(), NotificationType.COMMENT_REPLIED)).isZero();
    }

    @Test void 익명_글의_글쓴이가_답글을_달면_알림에_누구인지_남지_않는다() {
        Member author = member(), commenter = member();
        long postId = posts.create(author.id(), new PostRequest("FREE", null, null, "익명 글", "본문", true)).id();
        long rootId = posts.addComment(commenter.id(), postId, "원댓글").id();

        posts.addComment(author.id(), postId, "글쓴이 답글", rootId);

        assertThat(received(commenter.id(), NotificationType.COMMENT_REPLIED)).isEqualTo(1);
        var row = db.queryForMap("SELECT actor_id FROM notification WHERE user_id=? AND type='COMMENT_REPLIED'", commenter.id());
        assertThat(row.get("actor_id")).isNull();
    }

    /** 커밋 뒤에 글이 지워져 익명 여부를 다시 조회할 수 없는 경우: 이벤트에 실린 값만 믿는다. */
    @Test void 답글_알림의_익명_여부는_글을_다시_조회하지_않고_이벤트_값을_쓴다() {
        Member author = member(), commenter = member();
        long postId = post(author);
        long rootId = posts.addComment(commenter.id(), postId, "원댓글").id();

        tx.executeWithoutResult(s -> events.publishEvent(new PostCommentedEvent(rootId + 1, postId, author.id(), rootId, true)));

        var row = db.queryForMap("SELECT actor_id FROM notification WHERE user_id=? AND type='COMMENT_REPLIED'", commenter.id());
        assertThat(row.get("actor_id")).isNull();
    }

    @Test void 익명_글의_글쓴이가_자기_댓글에_답글을_달아도_알림이_없다() {
        Member author = member();
        long postId = posts.create(author.id(), new PostRequest("FREE", null, null, "익명 글", "본문", true)).id();
        long rootId = posts.addComment(author.id(), postId, "글쓴이 댓글").id();

        posts.addComment(author.id(), postId, "글쓴이 답글", rootId);

        assertThat(received(author.id(), NotificationType.COMMENT_REPLIED)).isZero();
    }
}
