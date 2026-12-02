package com.ssafy.jobslab.domain.community;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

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
    public FollowController(JdbcTemplate db, CurrentUser currentUser) { this.db = db; this.currentUser = currentUser; }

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

    @PostMapping("/follow")
    @Transactional
    public ResponseEntity<FollowStatus> follow(Authentication auth, @PathVariable long id) {
        long me = currentUser.requireId(auth);
        if (me == id) throw self();
        int inserted;
        try {
            // 대상이 활성 회원일 때만 넣는다. 확인과 삽입 사이에 탈퇴해도 0행이 되어 404로 끝난다.
            inserted = db.update("INSERT INTO follow (follower_id, followee_id) SELECT ?, id FROM users WHERE id = ? AND status = 'ACTIVE'", me, id);
        } catch (DuplicateKeyException e) {
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_FOLLOWING", "이미 팔로우하고 있어요.");
        } catch (DataIntegrityViolationException e) {
            throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
        }
        if (inserted == 0) throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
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
