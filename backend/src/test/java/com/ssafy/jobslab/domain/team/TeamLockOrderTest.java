package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.context.ApplicationEventPublisher;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ExperienceLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackWrite;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.MemberRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRow;
import com.ssafy.jobslab.domain.team.mapper.TeamMapper;
import com.ssafy.jobslab.domain.team.service.FeedbackService;
import com.ssafy.jobslab.domain.team.service.InviteCodeGenerator;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 잠금 순서 회귀 테스트: 팀 기능의 모든 변경 경로는 users 행 → team 행 → experience 행 순으로만 잠근다.
 * <p>
 * MySQL(InnoDB)은 peer_feedback·team_share 를 넣을 때 FK 검사로 team 행에 공유 잠금을 건다. 그래서 한 경로가
 * experience 를 먼저 잡고 team 을 기다리면, team 을 먼저 잡고 experience 를 기다리는 다른 경로와 서로 기다려
 * 한쪽이 500 으로 끝난다(피드백 쓰기 × 공유 취소에서 실제로 났다). H2 는 FK 공유 잠금을 걸지 않아 이 교착을
 * 만들지 못하므로, 실제 DB 대신 "어떤 순서로 잠그는가"를 직접 본다. 실제 MySQL 동시 실행은 변경 기록의 검증에 있다.
 */
class TeamLockOrderTest {

    static final long ME = 1L;
    static final long OWNER = 2L;
    static final long TEAM = 7L;
    static final long EXPERIENCE = 100L;

    final TeamMapper mapper = mock(TeamMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    final TeamService teams = new TeamService(mapper, userLock, mock(InviteCodeGenerator.class), events);
    final FeedbackService feedbacks = new FeedbackService(mapper, userLock, events);

    void teamResponseStubs() {
        when(mapper.findTeam(TEAM)).thenReturn(Optional.of(new TeamRow(TEAM, "팀", "AAAAAAAA")));
        when(mapper.findMembers(TEAM)).thenReturn(List.of(new MemberRow(ME, "가")));
    }

    @Test void 피드백_쓰기는_users_team_experience_순으로_잠그고_넣는다() {
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(OWNER));
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countShare(TEAM, EXPERIENCE)).thenReturn(1);
        when(mapper.lockTeam(TEAM)).thenReturn(Optional.of(TEAM));
        when(mapper.lockExperience(EXPERIENCE)).thenReturn(Optional.of(new ExperienceLock(OWNER, 3)));
        doAnswer(call -> {
            FeedbackWrite write = call.getArgument(0);
            write.setId(9L);
            return null;
        }).when(mapper).insertFeedback(any());
        when(mapper.findFeedback(9L)).thenReturn(
                Optional.of(new FeedbackRow(9L, ME, "가", "ACTIVE", false, "글", false, LocalDateTime.now(), null)));

        feedbacks.create(ME, EXPERIENCE, "글");

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockTeam(TEAM);
        order.verify(mapper).lockExperience(EXPERIENCE);
        order.verify(mapper).insertFeedback(any());
    }

    @Test void 피드백_쓰기는_공유되지_않은_경험의_행을_잠그지_않는다() {
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(OWNER));
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countShare(TEAM, EXPERIENCE)).thenReturn(0);

        assertThatThrownBy(() -> feedbacks.create(ME, EXPERIENCE, "글"))
                .isInstanceOf(ApiException.class);

        verify(mapper, never()).lockTeam(anyLong());
        verify(mapper, never()).lockExperience(anyLong());
    }

    @Test void 공유는_users_team_experience_순이다() {
        when(mapper.findTeamIdByUser(OWNER)).thenReturn(Optional.of(TEAM));
        when(mapper.lockOwnedExperience(EXPERIENCE, OWNER)).thenReturn(Optional.of(EXPERIENCE));

        teams.share(OWNER, EXPERIENCE);

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(OWNER);
        order.verify(mapper).lockTeam(TEAM);
        order.verify(mapper).lockOwnedExperience(EXPERIENCE, OWNER);
        order.verify(mapper).insertShare(TEAM, EXPERIENCE);
    }

    @Test void 공유_취소는_users_team_experience_순이다() {
        when(mapper.findTeamIdByUser(OWNER)).thenReturn(Optional.of(TEAM));
        when(mapper.lockOwnedExperience(EXPERIENCE, OWNER)).thenReturn(Optional.of(EXPERIENCE));

        teams.unshare(OWNER, EXPERIENCE);

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(OWNER);
        order.verify(mapper).lockTeam(TEAM);
        order.verify(mapper).lockOwnedExperience(EXPERIENCE, OWNER);
        order.verify(mapper).deleteShare(TEAM, EXPERIENCE);
    }

    @Test void 합류는_users_team_순이고_경험을_잠그지_않는다() {
        teamResponseStubs();
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.empty());
        when(mapper.lockTeamByCode("AAAAAAAA")).thenReturn(Optional.of(new TeamRow(TEAM, "팀", "AAAAAAAA")));
        when(mapper.countMembers(TEAM)).thenReturn(1);

        teams.join(ME, "aaaaaaaa");

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockTeamByCode("AAAAAAAA");
        order.verify(mapper).insertMember(TEAM, ME);
        verify(mapper, never()).lockExperience(anyLong());
    }

    @Test void 나가기는_users_team_순이고_경험을_잠그지_않는다() {
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countMembers(TEAM)).thenReturn(1);

        teams.leave(ME);

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockTeam(TEAM);
        order.verify(mapper).deleteSharesOfUser(TEAM, ME);
        order.verify(mapper).deleteMember(TEAM, ME);
        verify(mapper, never()).lockExperience(anyLong());
        verify(mapper, never()).lockOwnedExperience(anyLong(), anyLong());
    }

    @Test void 채택과_삭제는_피드백_행만_잠그고_team_experience_행은_잠그지_않는다() {
        when(mapper.lockFeedback(9L)).thenReturn(Optional.of(new FeedbackLock(EXPERIENCE, TEAM, ME, false)));
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(ME));
        when(mapper.findFeedback(9L)).thenReturn(
                Optional.of(new FeedbackRow(9L, ME, "가", "ACTIVE", false, "글", true, LocalDateTime.now(), null)));

        feedbacks.adopt(ME, 9L);
        feedbacks.unadopt(ME, 9L);
        feedbacks.delete(ME, 9L);

        verify(mapper, never()).lockTeam(anyLong());
        verify(mapper, never()).lockExperience(anyLong());
        verify(mapper, never()).lockOwnedExperience(anyLong(), anyLong());
    }

}
