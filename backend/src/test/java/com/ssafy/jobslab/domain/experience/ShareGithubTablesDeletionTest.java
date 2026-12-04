package com.ssafy.jobslab.domain.experience;

import static org.assertj.core.api.Assertions.*;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import com.ssafy.jobslab.domain.auth.WithdrawalService;

/** JL15·JL16 테이블 3개(share_link, oauth_account, evidence_link)가 경험 삭제·회원 탈퇴를 막지 않는지 본다. API·Mapper 는 아직 없어 행은 SQL 로 넣는다. */
@SpringBootTest
@ActiveProfiles("test")
class ShareGithubTablesDeletionTest {
    @Autowired JdbcTemplate db;
    @Autowired ExperienceService experiences;
    @Autowired WithdrawalService withdrawals;
    @Autowired PasswordEncoder encoder;

    private long user(String prefix) {
        String login = prefix + "-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, encoder.encode("password123"), "name", "nickname");
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }
    private long experience(long userId) {
        return experiences.create(userId, new ExperienceService.Request(LocalDate.now(), "SELF", "share github test", null, List.of(new ExperienceService.TagInput(1L, 1))));
    }
    private long snapshot(long userId) {
        db.update("INSERT INTO analysis_snapshot(user_id,period_start,period_end,input_revision,formula_version,dictionary_version,status) VALUES (?,?,?,1,'v1','v1','CURRENT')",
                userId, LocalDate.now().minusDays(30), LocalDate.now());
        return db.queryForObject("SELECT MAX(id) FROM analysis_snapshot WHERE user_id=?", Long.class, userId);
    }
    /** token_hash 는 SHA-256 16진수 64자. 테스트에서는 UUID 두 개로 64자를 만든다. */
    private String tokenHash() { return (UUID.randomUUID().toString() + UUID.randomUUID()).replace("-", ""); }
    private void shareLink(long ownerId, long snapshotId) {
        db.update("INSERT INTO share_link(owner_id,snapshot_id,job_role_id,token_hash,expires_at) VALUES (?,?,1,?,?)",
                ownerId, snapshotId, tokenHash(), java.sql.Timestamp.valueOf(java.time.LocalDateTime.now().plusDays(7)));
    }
    private void oauth(long userId) {
        db.update("INSERT INTO oauth_account(user_id,provider,provider_user_id,provider_login) VALUES (?,'GITHUB',?,?)", userId, UUID.randomUUID().toString(), "octocat");
    }
    private void evidence(long experienceId, long userId, String url) {
        db.update("INSERT INTO evidence_link(experience_id,user_id,kind,url,owner,repo) VALUES (?,?,'REPO',?,'octocat','hello')", experienceId, userId, url);
    }
    private int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    @Test void 탈퇴하면_공유_링크와_GitHub_연결과_근거_링크가_모두_지워진다() {
        long leaver = user("sg-leave"), other = user("sg-other");
        long mine = experience(leaver), theirs = experience(other);
        long mySnapshot = snapshot(leaver), theirSnapshot = snapshot(other);
        shareLink(leaver, mySnapshot);
        oauth(leaver);
        evidence(mine, leaver, "https://github.com/octocat/hello");
        shareLink(other, theirSnapshot);
        oauth(other);
        evidence(theirs, other, "https://github.com/octocat/hello");

        assertThatCode(() -> withdrawals.withdraw(leaver, "password123")).doesNotThrowAnyException();

        assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", leaver)).isZero();
        assertThat(count("SELECT COUNT(*) FROM share_link WHERE snapshot_id=?", mySnapshot)).isZero();
        assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", leaver)).isZero();
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=? OR experience_id=?", leaver, mine)).isZero();
        // 다른 사용자의 행은 그대로다.
        assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", other)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM oauth_account WHERE user_id=?", other)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE user_id=?", other)).isEqualTo(1);
    }

    @Test void 경험을_지우면_근거_링크만_지워지고_공유_링크는_그대로다() {
        long owner = user("sg-exp");
        long exp = experience(owner), other = experience(owner);
        long snap = snapshot(owner);
        shareLink(owner, snap);
        evidence(exp, owner, "https://github.com/octocat/hello");
        evidence(other, owner, "https://github.com/octocat/world");

        assertThatCode(() -> experiences.delete(owner, exp)).doesNotThrowAnyException();

        assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", exp)).isZero();
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE experience_id=?", exp)).isZero();
        // 다른 경험의 근거와 공유 링크는 그대로다. 공유는 경험이 아니라 분석(snapshot)을 가리킨다.
        assertThat(count("SELECT COUNT(*) FROM evidence_link WHERE experience_id=?", other)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM share_link WHERE owner_id=?", owner)).isEqualTo(1);
    }
}
