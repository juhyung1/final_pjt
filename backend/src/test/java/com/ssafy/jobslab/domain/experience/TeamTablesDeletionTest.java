package com.ssafy.jobslab.domain.experience;

import static org.assertj.core.api.Assertions.*;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import com.ssafy.jobslab.domain.auth.WithdrawalService;

/** JL11 팀 테이블 4개(team, team_member, team_share, peer_feedback)가 경험 삭제·회원 탈퇴를 막지 않는지 본다. API(TeamApiTest 가 본다)를 거치지 않고 행을 SQL 로 바로 넣어 삭제 규칙만 따로 확인한다. */
@SpringBootTest
@ActiveProfiles("test")
class TeamTablesDeletionTest {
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
        return experiences.create(userId, new ExperienceService.Request(LocalDate.now(), "SELF", "team test", null, List.of(new ExperienceService.TagInput(1L, 1))));
    }
    private long team(long createdBy) {
        db.update("INSERT INTO team(name,invite_code,created_by) VALUES (?,?,?)", "team", UUID.randomUUID().toString().substring(0, 8), createdBy);
        return db.queryForObject("SELECT MAX(id) FROM team WHERE created_by=?", Long.class, createdBy);
    }
    private void member(long teamId, long userId) { db.update("INSERT INTO team_member(team_id,user_id) VALUES (?,?)", teamId, userId); }
    private void share(long teamId, long experienceId) { db.update("INSERT INTO team_share(team_id,experience_id) VALUES (?,?)", teamId, experienceId); }
    private long feedback(long experienceId, long teamId, long authorId) {
        db.update("INSERT INTO peer_feedback(experience_id,team_id,author_id,body,experience_revision) VALUES (?,?,?,?,1)", experienceId, teamId, authorId, "feedback");
        return db.queryForObject("SELECT MAX(id) FROM peer_feedback WHERE experience_id=? AND author_id=?", Long.class, experienceId, authorId);
    }
    private int count(String sql, Object... args) { return db.queryForObject(sql, Integer.class, args); }

    @Test void 경험을_지우면_공유와_피드백도_지워진다() {
        long owner = user("team-del-owner"), mate = user("team-del-mate");
        long team = team(owner);
        member(team, owner); member(team, mate);
        long exp = experience(owner), other = experience(owner);
        share(team, exp); share(team, other);
        feedback(exp, team, mate); feedback(other, team, mate);

        experiences.delete(owner, exp);

        assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", exp)).isZero();
        assertThat(count("SELECT COUNT(*) FROM team_share WHERE experience_id=?", exp)).isZero();
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", exp)).isZero();
        // 다른 경험의 공유·피드백은 그대로다.
        assertThat(count("SELECT COUNT(*) FROM team_share WHERE experience_id=?", other)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", other)).isEqualTo(1);
    }

    @Test void 탈퇴하면_내_공유와_피드백과_팀원_행은_지우고_남의_경험에_쓴_피드백과_내가_만든_팀은_남긴다() {
        long leaver = user("team-leave"), other = user("team-other");
        long ownTeam = team(leaver), otherTeam = team(other);
        member(ownTeam, leaver);
        member(otherTeam, other);
        long mine = experience(leaver), theirs = experience(other);
        share(ownTeam, mine);
        feedback(mine, ownTeam, other);                 // 내 경험에 남이 쓴 피드백: 경험과 함께 지워진다
        share(otherTeam, theirs);
        long written = feedback(theirs, otherTeam, leaver); // 남의 경험에 내가 쓴 피드백: 남는다

        assertThatCode(() -> withdrawals.withdraw(leaver, "password123")).doesNotThrowAnyException();

        assertThat(count("SELECT COUNT(*) FROM experience WHERE id=?", mine)).isZero();
        assertThat(count("SELECT COUNT(*) FROM team_share WHERE experience_id=?", mine)).isZero();
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE experience_id=?", mine)).isZero();
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", leaver)).isZero();
        assertThat(count("SELECT COUNT(*) FROM team WHERE id=?", ownTeam)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", other)).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM peer_feedback WHERE id=? AND author_id=?", written, leaver)).isEqualTo(1);
        assertThat(db.queryForObject("SELECT nickname FROM users WHERE id=?", String.class, leaver)).isEqualTo("탈퇴한 사용자");
    }

    @Test void 한_사용자는_두_팀에_들어갈_수_없다() {
        long owner = user("team-one"), joiner = user("team-two");
        long first = team(owner), second = team(owner);
        member(first, joiner);

        assertThatThrownBy(() -> member(second, joiner)).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(count("SELECT COUNT(*) FROM team_member WHERE user_id=?", joiner)).isEqualTo(1);
    }
}
