package com.ssafy.jobslab.domain.auth;

import com.ssafy.jobslab.domain.auth.email.PasswordService;
import com.ssafy.jobslab.domain.auth.google.GoogleLoginService;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
import com.ssafy.jobslab.global.auth.CurrentUser;
import com.ssafy.jobslab.global.error.ApiException;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.notification.service.NotificationStream;

@RestController
@RequestMapping("/api/users")
public class UserController {
    private final JdbcTemplate db;
    private final WithdrawalService withdrawals;
    private final AnalysisInputLock inputLock;
    private final CurrentUser currentUser;
    private final NotificationStream notificationStream;
    private final AccountService accounts;
    private final GoogleLoginService googleLogin;
    private final PasswordService passwords;
    private final SessionLogin sessionLogin;
    public UserController(JdbcTemplate db, WithdrawalService withdrawals, AnalysisInputLock inputLock, CurrentUser currentUser, NotificationStream notificationStream, AccountService accounts, GoogleLoginService googleLogin, PasswordService passwords, SessionLogin sessionLogin) { this.db = db; this.withdrawals = withdrawals; this.inputLock = inputLock; this.currentUser = currentUser; this.notificationStream = notificationStream; this.accounts = accounts; this.googleLogin = googleLogin; this.passwords = passwords; this.sessionLogin = sessionLogin; }
    /** 탐색 목표 값 목록 (ERD user_profile.explore_goal). null·빈 문자열은 "고르지 않음"으로 보고 null로 저장한다. */
    static final Set<String> EXPLORE_GOALS = Set.of("BROAD", "COMPARE", "PREPARE");
    public record Profile(@Min(0) Integer weeklyMinutes, String exploreGoal,
            @Size(max=255) String projectName, java.time.LocalDate projectEndDate,
            @Size(max=100) String currentRole) { }
    public record Update(@Size(min=1,max=50) String nickname) { }
    public record Roles(List<Long> jobRoleIds) { }
    /** 비밀번호 회원은 password 필수, 구글 가입 회원은 비우고 먼저 구글 재인증(/api/auth/google/start?mode=reauth)을 한다. */
    public record Withdrawal(@Size(max=72) String password) { }
    /** 새 비밀번호는 가입과 같은 규칙. 현재 비밀번호는 규칙 전에 만든 것도 받는다. */
    public record PasswordChange(@NotBlank @Size(max=72) String currentPassword,
            @NotBlank @Size(min=PasswordRule.MIN, max=PasswordRule.MAX, message=PasswordRule.MESSAGE)
            @Pattern(regexp=PasswordRule.PATTERN, message=PasswordRule.MESSAGE) String newPassword) { }
    public record PasswordCheck(@NotBlank @Size(max=72) String currentPassword) { }

    /** 비밀번호 변경. 이 기기는 로그인을 유지하고 다른 로그인 세션은 끊는다. 구글 가입 회원은 403. */
    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@AuthenticationPrincipal AuthController.UserResponse user, @Valid @RequestBody PasswordChange input, HttpServletRequest request) {
        int version = passwords.change(user.id(), input.currentPassword(), input.newPassword());
        sessionLogin.keep(request, version);
        notificationStream.disconnect(user.id());
    }

    /** 현재 비밀번호 확인(입력칸을 벗어날 때). 바꾸지 않는다. 10분에 10번 틀리면 429. */
    @PostMapping("/me/password/check")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void checkPassword(@AuthenticationPrincipal AuthController.UserResponse user, @Valid @RequestBody PasswordCheck input) {
        passwords.verifyCurrent(user.id(), input.currentPassword());
    }

    @DeleteMapping("/me")
    public ResponseEntity<Void> withdraw(@AuthenticationPrincipal AuthController.UserResponse user, @Valid @RequestBody Withdrawal input, HttpServletRequest request) {
        // 재인증 표시는 맞든 틀리든 여기서 한 번 쓰고 지운다(비밀번호 회원이면 쓰지 않아도 지운다).
        boolean googleReauthed = googleLogin.consumeReauth(request.getSession(false), user.id());
        withdrawals.withdraw(user.id(), input == null ? null : input.password(), googleReauthed);
        // withdraw() 는 @Transactional 이라 여기 올 때 이미 커밋됐다. 커밋 전에 닫으면 롤백돼도 연결만 끊긴다.
        notificationStream.close(user.id(), "WITHDRAWN");
        var session = request.getSession(false);
        if (session != null) session.invalidate();
        SecurityContextHolder.clearContext();
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public Map<String,Object> me(@AuthenticationPrincipal AuthController.UserResponse user) {
        Map<String,Object> result = db.queryForMap("SELECT id, login_id AS loginId, nickname, role FROM users WHERE id = ? AND status = 'ACTIVE'", user.id());
        // 화면이 탈퇴 확인 방식을 고른다: 비밀번호가 없으면 구글 가입 회원(GOOGLE), 있으면 PASSWORD
        Boolean hasPassword = db.queryForObject("SELECT password_hash <> '' FROM users WHERE id = ?", Boolean.class, user.id());
        result.put("loginType", Boolean.TRUE.equals(hasPassword) ? "PASSWORD" : "GOOGLE");
        result.put("jobRoleIds", db.queryForList("SELECT job_role_id FROM user_interest_role WHERE user_id = ?", Long.class, user.id()));
        result.put("email", emailOf(user.id(), (String) result.get("loginId")));
        return result;
    }

    /** 본인에게만 보이는 이메일. 이메일 가입 회원은 로그인 아이디가 이메일이고, 구글 가입 회원의 주소는 연결 행에 있다. 예전 아이디 회원은 null. */
    private String emailOf(long userId, String loginId) {
        if (loginId.contains("@")) return loginId;
        return googleLogin.emailOf(userId).orElse(null);
    }

    /** 온보딩(첫 둘러보기)을 봤다고 계정에 남긴다. 여러 번 불러도 같은 결과(멱등)이고, 처음 본 시각은 바뀌지 않는다. */
    @PutMapping("/me/onboarding")
    public Map<String,Object> markOnboardingSeen(@AuthenticationPrincipal AuthController.UserResponse user) {
        accounts.markOnboardingSeen(user.id());
        return Map.of("onboardingSeen", true);
    }

    @GetMapping("/me/profile")
    public Profile profile(@AuthenticationPrincipal AuthController.UserResponse user) {
        return db.query("SELECT weekly_minutes, explore_goal, project_name, project_end_date, current_role FROM user_profile WHERE user_id = ?", rs -> {
            if (!rs.next()) return new Profile(null, null, null, null, null);
            var date = rs.getDate(4);
            return new Profile((Integer) rs.getObject(1), rs.getString(2), rs.getString(3), date == null ? null : date.toLocalDate(), rs.getString(5));
        }, user.id());
    }

    private void ensureProfile(long id) {
        if (db.queryForObject("SELECT COUNT(*) FROM user_profile WHERE user_id = ?", Integer.class, id) == 0)
            db.update("INSERT INTO user_profile (user_id) VALUES (?)", id);
    }

    @PutMapping("/me/profile") @Transactional
    public Profile saveProfile(@AuthenticationPrincipal AuthController.UserResponse user, @Valid @RequestBody Profile input) {
        String exploreGoal = input.exploreGoal() == null || input.exploreGoal().isBlank() ? null : input.exploreGoal();
        if (exploreGoal != null && !EXPLORE_GOALS.contains(exploreGoal))
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_EXPLORE_GOAL", "탐색 목표는 BROAD·COMPARE·PREPARE 중에서 골라 주세요.");
        inputLock.lock(user.id());
        ensureProfile(user.id());
        db.update("UPDATE user_profile SET weekly_minutes=?, explore_goal=?, project_name=?, project_end_date=?, current_role=? WHERE user_id=?",
                input.weeklyMinutes(), exploreGoal, input.projectName(), input.projectEndDate(), input.currentRole(), user.id());
        return profile(user);
    }

    @PatchMapping("/me") @Transactional
    public Map<String,Object> update(@AuthenticationPrincipal AuthController.UserResponse user, @Valid @RequestBody Update input) {
        inputLock.lock(user.id());
        if (input.nickname() != null) {
            if (input.nickname().isBlank()) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_NICKNAME", "닉네임을 입력해 주세요.");
            String nickname = input.nickname().trim();
            String current = db.queryForObject("SELECT nickname FROM users WHERE id=?", String.class, user.id());
            // 지금 닉네임 그대로면 검사하지 않는다. 중복 검사(12/21) 전부터 다른 회원과 닉네임이 겹친 회원이 그대로 저장을
            // 눌렀을 때 409가 나면 안 된다. 바꿀 때만 검사한다(자기 id 는 빼고 센다).
            if (!nickname.equals(current)) {
                accounts.checkNickname(nickname, user.id());
                db.update("UPDATE users SET nickname=? WHERE id=?", nickname, user.id());
            }
        }
        return me(user);
    }

    @PutMapping("/me/interest-roles") @Transactional
    public Map<String,Object> roles(@AuthenticationPrincipal AuthController.UserResponse user, @RequestBody Roles input) {
        inputLock.lock(user.id());
        if (input.jobRoleIds() == null || input.jobRoleIds().stream().anyMatch(id -> id == null || db.queryForObject("SELECT COUNT(*) FROM job_role WHERE id=?", Integer.class, id) == 0)
                || input.jobRoleIds().stream().distinct().count() != input.jobRoleIds().size())
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_JOB_ROLES", "관심 직무를 확인해 주세요.");
        db.update("DELETE FROM user_interest_role WHERE user_id=?", user.id());
        input.jobRoleIds().forEach(id -> db.update("INSERT INTO user_interest_role (user_id, job_role_id) VALUES (?, ?)", user.id(), id));
        return me(user);
    }

    @GetMapping("/{id}")
    public Map<String,Object> publicProfile(Authentication auth, @PathVariable long id) {
        long me = currentUser.requireId(auth);
        var users = db.queryForList("SELECT id, nickname, role FROM users WHERE id=? AND status='ACTIVE'", id);
        if (users.isEmpty()) throw ApiException.notFound("USER_NOT_FOUND", "회원을 찾을 수 없어요.");
        var result = users.get(0);
        // 멘토 표시와 관심 직무 이름(12/23 결정: 공개 프로필에 보인다). 운영자 여부는 내보내지 않으려고 role 은 뺀다.
        result.put("mentor", "MENTOR".equals(result.remove("role")));
        result.put("interestRoles", db.queryForList("SELECT r.name FROM user_interest_role i JOIN job_role r ON r.id=i.job_role_id WHERE i.user_id=? ORDER BY r.id", String.class, id));
        // S-04: 팔로워·팔로잉 수와 내가 팔로우 중인지 (F1311). 내 프로필이면 버튼을 숨긴다.
        result.put("me", me == id);
        result.put("following", db.queryForObject("SELECT COUNT(*) FROM follow WHERE follower_id=? AND followee_id=?", Integer.class, me, id) > 0);
        result.put("followerCount", db.queryForObject("SELECT COUNT(*) FROM follow WHERE followee_id=?", Long.class, id));
        result.put("followingCount", db.queryForObject("SELECT COUNT(*) FROM follow WHERE follower_id=?", Long.class, id));
        // 게시판과 작성일(12/23). 시각은 드라이버마다 다른 타입으로 나오지 않게 LocalDateTime 으로 읽는다.
        result.put("activities", db.query("SELECT id, title, board_type, created_at FROM post WHERE author_id=? AND anonymous=FALSE AND visibility='PUBLIC' ORDER BY created_at DESC",
                (rs, i) -> new PublicActivity(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getObject(4, LocalDateTime.class)), id));
        return result;
    }

    /** 공개 프로필의 공개 활동 한 줄. */
    public record PublicActivity(long id, String title, String boardType, LocalDateTime createdAt) {}
}
