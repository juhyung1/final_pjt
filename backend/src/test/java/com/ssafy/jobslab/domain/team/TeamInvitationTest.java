package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import com.ssafy.jobslab.domain.team.service.TeamInvitationService;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 회원을 지정한 팀 초대 (WT-07). 초대 저장은 새 트랜잭션이라 @Transactional 을 붙이지 않고, 새로 만든 회원 id 로만 센다.
 */
@SpringBootTest
@ActiveProfiles("test")
class TeamInvitationTest {

    @Autowired JdbcTemplate db;
    @Autowired TeamService teams;
    @Autowired TeamInvitationService invitations;

    long user() {
        String login = "invite-" + UUID.randomUUID();
        db.update("INSERT INTO users(login_id,password_hash,name,nickname) VALUES (?,?,?,?)", login, "x", "name", login.substring(0, 20));
        return db.queryForObject("SELECT id FROM users WHERE login_id=?", Long.class, login);
    }

    int invites(long userId) {
        return db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type='TEAM_INVITED'", Integer.class, userId);
    }

    long inviteId(long userId) {
        return db.queryForObject("SELECT id FROM notification WHERE user_id=? AND type='TEAM_INVITED'", Long.class, userId);
    }

    static void rejected(Runnable work, String code) {
        assertThatThrownBy(work::run).isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo(code));
    }

    @Test void 초대하면_상대에게_초대_알림이_가고_수락하면_팀원이_되고_알림은_지워진다() {
        long owner = user(), guest = user();
        teams.create(owner, "초대팀");

        invitations.invite(owner, guest);

        assertThat(db.queryForObject("SELECT message FROM notification WHERE id=?", String.class, inviteId(guest))).isEqualTo("'초대팀' 팀에 초대받았어요.");
        assertThat(teams.me(guest)).isNull();
        var team = invitations.accept(guest, inviteId(guest));
        assertThat(team.memberCount()).isEqualTo(2);
        assertThat(invites(guest)).isZero();
        assertThat(db.queryForObject("SELECT COUNT(*) FROM notification WHERE user_id=? AND type='TEAM_JOINED'", Integer.class, owner)).isEqualTo(1);
    }

    @Test void 거절하면_알림만_지워지고_다시_초대할_수_있다() {
        long owner = user(), guest = user();
        teams.create(owner, "초대팀");
        invitations.invite(owner, guest);
        rejected(() -> invitations.invite(owner, guest), "ALREADY_INVITED");

        invitations.decline(guest, inviteId(guest));

        assertThat(teams.me(guest)).isNull();
        invitations.invite(owner, guest);
        assertThat(invites(guest)).isEqualTo(1);
    }

    @Test void 남의_초대나_다른_알림에는_답할_수_없다() {
        long owner = user(), guest = user(), other = user();
        teams.create(owner, "초대팀");
        invitations.invite(owner, guest);
        long id = inviteId(guest);

        rejected(() -> invitations.accept(other, id), "INVITATION_NOT_FOUND");
        rejected(() -> invitations.decline(other, id), "INVITATION_NOT_FOUND");
        invitations.accept(guest, id);
        long joined = db.queryForObject("SELECT id FROM notification WHERE user_id=? AND type='TEAM_JOINED'", Long.class, owner);
        rejected(() -> invitations.decline(owner, joined), "INVITATION_NOT_FOUND");
    }

    @Test void 초대할_수_없는_경우는_이유마다_거절한다() {
        long owner = user(), loner = user(), taken = user(), gone = user();
        rejected(() -> invitations.invite(loner, taken), "NOT_IN_TEAM");
        teams.create(owner, "초대팀");
        teams.create(taken, "다른팀");
        db.update("UPDATE users SET status='WITHDRAWN' WHERE id=?", gone);
        rejected(() -> invitations.invite(owner, owner), "SELF_INVITE");
        rejected(() -> invitations.invite(owner, taken), "INVITEE_IN_TEAM");
        rejected(() -> invitations.invite(owner, gone), "USER_NOT_FOUND");
    }

    @Test void 초대한_사람이_팀을_나갔거나_그사이_다른_팀에_들어갔으면_수락할_수_없다() {
        long owner = user(), guest = user(), member = user();
        String code = teams.create(owner, "초대팀").inviteCode();
        teams.join(member, code);
        invitations.invite(owner, guest);
        teams.leave(owner);
        rejected(() -> invitations.accept(guest, inviteId(guest)), "INVITATION_EXPIRED");
        assertThat(invites(guest)).isEqualTo(1);

        long late = user();
        invitations.invite(member, late);
        teams.create(late, "새 팀");
        rejected(() -> invitations.accept(late, inviteId(late)), "ALREADY_IN_TEAM");
    }
}
