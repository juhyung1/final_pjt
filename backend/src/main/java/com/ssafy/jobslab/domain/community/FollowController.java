package com.ssafy.jobslab.domain.community;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import com.ssafy.jobslab.domain.notification.event.UserFollowedEvent;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * F1311 팔로우·팔로잉. 탈퇴하면 follow 행을 지우므로(WithdrawalService) 목록에는 활성 회원만 남는다.
 */
@RestController
@RequestMapping("/api/users/{id}")
public class FollowController {
    /** 팔로우·취소 후 화면이 바로 다시 그릴 수 있도록 상태와 수를 돌려준다. */
    public record FollowStatus(long userId, boolean following, long followerCount, long followingCount) {}
    public record FollowUser(long id, String nickname, LocalDateTime followedAt) {}

    private final JdbcTemplate db;
    private final CurrentUser currentUser;
    private final ApplicationEventPublisher events;
    public FollowController(JdbcTemplate db, CurrentUser currentUser, ApplicationEventPublisher events) {
        this.db = db; this.currentUser = currentUser; this.events = events;
    }

    private void requireActive(long id) {
        if (db.queryForObject("SELECT COUNT(*) FROM users WHERE id = ? AND status = 'ACTIVE'", Integer.class, id) == 0)
            throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
    }
    private static ApiException self() { return new ApiException(HttpStatus.CONFLICT, "SELF_FOLLOW", "나 자신은 팔로우할 수 없어요."); }

    FollowStatus status(long me, long target) {
        boolean following = db.queryForObject("SELECT COUNT(*) FROM follow WHERE follower_id = ? AND followee_id = ?", Integer.class, me, target) > 0;
        long followers = db.queryForObject("SELECT COUNT(*) FROM follow WHERE followee_id = ?", Long.class, target);
        long followings = db.queryForObject("SELECT COUNT(*) FROM follow WHERE follower_id = ?", Long.class, target);
        return new FollowStatus(target, following, followers, followings);
    }

    /** users 행을 탈퇴 처리(WithdrawalService)와 같은 FOR UPDATE로 잠그고, 지금도 활성인지 돌려준다. */
    private boolean lockActive(long id) {
        return !db.queryForList("SELECT id FROM users WHERE id = ? AND status = 'ACTIVE' FOR UPDATE", Long.class, id).isEmpty();
    }

    // READ COMMITTED: MySQL 기본(REPEATABLE READ)은 requireId에서 잡은 스냅샷을 끝까지 써서, 잠금을 기다리는 동안
    // 다른 요청이 넣은 팔로우가 응답의 followerCount에 빠진다. 문장마다 새로 읽도록 이 트랜잭션만 낮춘다.
    @PostMapping("/follow")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ResponseEntity<FollowStatus> follow(Authentication auth, @PathVariable long id) {
        long me = currentUser.requireId(auth);
        if (me == id) throw self();
        // requireId 이후 요청자가 다른 세션에서 탈퇴할 수 있다. 요청자·대상 행을 모두 잠근 뒤 다시 확인해야
        // 탈퇴 트랜잭션이 끝날 때까지 기다리고, 끝난 뒤에는 WITHDRAWN을 보게 된다.
        // 잠금은 id가 작은 행부터 건다. 맞팔로우(A→B, B→A)가 동시에 와도 같은 순서로 잡으므로 교착이 생기지 않는다.
        boolean meActive = true, targetActive = true;
        for (long lockId : new long[] { Math.min(me, id), Math.max(me, id) }) {
            boolean active = lockActive(lockId);
            if (lockId == me) meActive = active; else targetActive = active;
        }
        if (!meActive) throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.");
        if (!targetActive) throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
        try {
            db.update("INSERT INTO follow (follower_id, followee_id) VALUES (?, ?)", me, id);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_FOLLOWING", "이미 팔로우하고 있어요.");
        }
        // 새 행이 들어간 경우에만 여기까지 온다(중복은 위에서 409). 알림은 커밋된 뒤 리스너가 만든다.
        events.publishEvent(new UserFollowedEvent(me, id));
        return ResponseEntity.status(HttpStatus.CREATED).body(status(me, id));
    }

    /** 이미 취소된 상태여도 204다. 두 번 눌러도 같은 결과가 되도록 한다. */
    @DeleteMapping("/follow")
    @Transactional
    public ResponseEntity<Void> unfollow(Authentication auth, @PathVariable long id) {
        long me = currentUser.requireId(auth);
        if (me == id) throw self();
        requireActive(id);
        db.update("DELETE FROM follow WHERE follower_id = ? AND followee_id = ?", me, id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/followers")
    public PageResponse<FollowUser> followers(Authentication auth, @PathVariable long id, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return list(auth, id, page, size, "followee_id", "follower_id");
    }

    @GetMapping("/followings")
    public PageResponse<FollowUser> followings(Authentication auth, @PathVariable long id, @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return list(auth, id, page, size, "follower_id", "followee_id");
    }

    /** owner 열이 id인 행에서 other 열의 회원을 최근 팔로우 순으로 돌려준다. 열 이름은 이 클래스의 상수만 들어온다. */
    private PageResponse<FollowUser> list(Authentication auth, long id, int page, int size, String owner, String other) {
        currentUser.requireId(auth);
        if (page < 0 || size < 1 || size > 50 || (long) page * size > Integer.MAX_VALUE) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE", "페이지를 확인해 주세요.");
        requireActive(id);
        String from = " FROM follow f JOIN users u ON u.id = f." + other + " AND u.status = 'ACTIVE' WHERE f." + owner + " = ?";
        long total = db.queryForObject("SELECT COUNT(*)" + from, Long.class, id);
        List<FollowUser> content = db.query("SELECT u.id, u.nickname, f.created_at" + from + " ORDER BY f.created_at DESC, u.id DESC LIMIT ? OFFSET ?",
                (rs, n) -> new FollowUser(rs.getLong(1), rs.getString(2), rs.getObject(3, LocalDateTime.class)), id, size, page * size);
        return new PageResponse<>(content, page, size, total);
    }
}
