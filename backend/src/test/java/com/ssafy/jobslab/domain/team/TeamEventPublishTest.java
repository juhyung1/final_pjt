package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.notification.event.FeedbackAdoptedEvent;
import com.ssafy.jobslab.domain.notification.event.FeedbackCreatedEvent;
import com.ssafy.jobslab.domain.notification.event.TeamJoinedEvent;
import com.ssafy.jobslab.domain.team.dto.TeamDtos;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.ExperienceLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.FeedbackWrite;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.MemberRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamWrite;
import com.ssafy.jobslab.domain.team.mapper.TeamMapper;
import com.ssafy.jobslab.domain.team.service.FeedbackService;
import com.ssafy.jobslab.domain.team.service.InviteCodeGenerator;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 알림 이벤트 연결 (WD-06): 피드백 쓰기·채택·팀 합류가 저장한 뒤 이벤트를 "한 번만" 발행하고,
 * 거절된 요청(403·404·409)과 이미 채택된 것을 다시 누르는 경우에는 발행하지 않는다.
 * DB 없이 매퍼와 발행기를 가짜로 두고 호출 횟수·순서·값을 본다. 이벤트가 커밋 뒤에만 알림이 되는지는 TeamNotificationFlowTest 가 본다.
 */
class TeamEventPublishTest {

    static final long ME = 1L;
    static final long OWNER = 2L;
    static final long AUTHOR = 3L;
    static final long TEAM = 7L;
    static final long EXPERIENCE = 100L;
    static final long FEEDBACK = 9L;

    final TeamMapper mapper = mock(TeamMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final InviteCodeGenerator codes = mock(InviteCodeGenerator.class);
    final ApplicationEventPublisher events = mock(ApplicationEventPublisher.class);
    final TeamService teams = new TeamService(mapper, userLock, codes, events);
    final FeedbackService feedbacks = new FeedbackService(mapper, userLock, events);

    // ---- 피드백 쓰기 ----

    /** 내(ME)가 주인(OWNER)의 경험에 피드백을 쓸 수 있는 상태: 같은 팀이고 공유 중. */
    void writable() {
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(OWNER));
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countShare(TEAM, EXPERIENCE)).thenReturn(1);
        when(mapper.lockTeam(TEAM)).thenReturn(Optional.of(TEAM));
        when(mapper.lockExperience(EXPERIENCE)).thenReturn(Optional.of(new ExperienceLock(OWNER, 3)));
        doAnswer(call -> {
            FeedbackWrite write = call.getArgument(0);
            write.setId(FEEDBACK);
            return null;
        }).when(mapper).insertFeedback(any());
        when(mapper.findFeedback(FEEDBACK)).thenReturn(
                Optional.of(new FeedbackRow(FEEDBACK, ME, "가", "ACTIVE", false, "글", false, LocalDateTime.now(), null)));
    }

    @Test void 피드백을_저장한_뒤_FeedbackCreatedEvent_를_한_번_발행한다() {
        writable();

        feedbacks.create(ME, EXPERIENCE, "글");

        InOrder order = inOrder(mapper, events);
        order.verify(mapper).insertFeedback(any());
        order.verify(events).publishEvent(new FeedbackCreatedEvent(FEEDBACK, EXPERIENCE, ME));
        verifyNoMoreInteractions(events);
    }

    @Test void 내_경험에_피드백을_쓰려다_403이면_이벤트를_발행하지_않는다() {
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(ME));

        assertThatThrownBy(() -> feedbacks.create(ME, EXPERIENCE, "글")).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(e.getCode()).isEqualTo("OWN_EXPERIENCE");
        });

        verifyNoInteractions(events);
    }

    @Test void 공유되지_않았거나_없는_경험이면_404이고_이벤트를_발행하지_않는다() {
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(OWNER));
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countShare(TEAM, EXPERIENCE)).thenReturn(0);
        assertThatThrownBy(() -> feedbacks.create(ME, EXPERIENCE, "글")).isInstanceOf(ApiException.class);

        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> feedbacks.create(ME, EXPERIENCE, "글")).isInstanceOf(ApiException.class);

        verifyNoInteractions(events);
        verify(mapper, never()).insertFeedback(any());
    }

    @Test void 잠근_뒤_공유가_꺼져_있으면_404이고_이벤트를_발행하지_않는다() {
        writable();
        when(mapper.countShare(TEAM, EXPERIENCE)).thenReturn(1, 0); // 처음 확인은 공유 중, 잠근 뒤 다시 보니 꺼짐

        assertThatThrownBy(() -> feedbacks.create(ME, EXPERIENCE, "글")).isInstanceOf(ApiException.class);

        verifyNoInteractions(events);
        verify(mapper, never()).insertFeedback(any());
    }

    // ---- 채택 ----

    /** 내(ME)가 주인인 경험에 AUTHOR 가 쓴 피드백. adopted 는 잠근 뒤에 읽은 값이다. */
    void ownFeedback(boolean adopted) {
        when(mapper.lockFeedback(FEEDBACK)).thenReturn(Optional.of(new FeedbackLock(EXPERIENCE, TEAM, AUTHOR, adopted)));
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(ME));
        when(mapper.findFeedback(FEEDBACK)).thenReturn(
                Optional.of(new FeedbackRow(FEEDBACK, AUTHOR, "나", "ACTIVE", false, "글", true, LocalDateTime.now(), null)));
    }

    @Test void 처음_채택하면_채택을_저장한_뒤_FeedbackAdoptedEvent_를_한_번_발행한다() {
        ownFeedback(false);

        feedbacks.adopt(ME, FEEDBACK);

        InOrder order = inOrder(mapper, events);
        order.verify(mapper).adoptFeedback(FEEDBACK);
        order.verify(events).publishEvent(new FeedbackAdoptedEvent(FEEDBACK, ME));
        verifyNoMoreInteractions(events);
    }

    @Test void 이미_채택된_피드백을_다시_채택하면_200이지만_이벤트를_발행하지_않는다() {
        ownFeedback(true);

        var item = feedbacks.adopt(ME, FEEDBACK);

        assertThat(item.adopted()).isTrue();
        verify(mapper).adoptFeedback(FEEDBACK);
        verifyNoInteractions(events);
    }

    @Test void 채택이_거절되면_이벤트를_발행하지_않고_채택도_저장하지_않는다() {
        // 주인이 아니지만 볼 수 있는 사람: 403 NOT_OWNER
        when(mapper.lockFeedback(FEEDBACK)).thenReturn(Optional.of(new FeedbackLock(EXPERIENCE, TEAM, AUTHOR, false)));
        when(mapper.findExperienceOwner(EXPERIENCE)).thenReturn(Optional.of(OWNER));
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countShare(TEAM, EXPERIENCE)).thenReturn(1);
        assertThatThrownBy(() -> feedbacks.adopt(ME, FEEDBACK)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
            assertThat(e.getCode()).isEqualTo("NOT_OWNER");
        });

        // 볼 수 없는 사람: 404
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> feedbacks.adopt(ME, FEEDBACK)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        // 없는 피드백: 404
        when(mapper.lockFeedback(FEEDBACK)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> feedbacks.adopt(ME, FEEDBACK)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        verifyNoInteractions(events);
        verify(mapper, never()).adoptFeedback(anyLong());
    }

    @Test void 채택_취소와_삭제는_이벤트를_발행하지_않는다() {
        ownFeedback(true);
        when(mapper.lockFeedback(FEEDBACK)).thenReturn(Optional.of(new FeedbackLock(EXPERIENCE, TEAM, ME, true)));

        feedbacks.unadopt(ME, FEEDBACK);
        feedbacks.delete(ME, FEEDBACK);

        verifyNoInteractions(events);
    }

    // ---- 팀 합류 ----

    void teamExists() {
        when(mapper.findTeam(TEAM)).thenReturn(Optional.of(new TeamRow(TEAM, "팀", "AAAAAAAA")));
        when(mapper.findMembers(TEAM)).thenReturn(List.of(new MemberRow(ME, "가")));
    }

    @Test void 합류하면_팀원을_넣은_뒤_TeamJoinedEvent_를_한_번_발행한다() {
        teamExists();
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.empty());
        when(mapper.lockTeamByCode("AAAAAAAA")).thenReturn(Optional.of(new TeamRow(TEAM, "팀", "AAAAAAAA")));
        when(mapper.countMembers(TEAM)).thenReturn(1);

        teams.join(ME, "aaaaaaaa");

        InOrder order = inOrder(mapper, events);
        order.verify(mapper).insertMember(TEAM, ME);
        order.verify(events).publishEvent(new TeamJoinedEvent(TEAM, ME));
        verifyNoMoreInteractions(events);
    }

    @Test void 합류가_409나_404로_끝나면_이벤트를_발행하지_않는다() {
        teamExists();
        when(mapper.lockTeamByCode("AAAAAAAA")).thenReturn(Optional.of(new TeamRow(TEAM, "팀", "AAAAAAAA")));

        // 이미 팀이 있음: 409
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        assertThatThrownBy(() -> teams.join(ME, "AAAAAAAA")).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo("ALREADY_IN_TEAM"));

        // 없는 초대 코드: 404
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> teams.join(ME, "ZZZZZZZZ")).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo("INVITE_CODE_NOT_FOUND"));

        // 정원이 찬 팀: 409
        when(mapper.countMembers(TEAM)).thenReturn(TeamDtos.MAX_MEMBERS);
        assertThatThrownBy(() -> teams.join(ME, "AAAAAAAA")).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo("TEAM_FULL"));

        // 동시에 두 번 합류해 UNIQUE 위반: 409
        when(mapper.countMembers(TEAM)).thenReturn(1);
        doThrow(new DuplicateKeyException("team_member.user_id")).when(mapper).insertMember(TEAM, ME);
        assertThatThrownBy(() -> teams.join(ME, "AAAAAAAA")).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo("ALREADY_IN_TEAM"));

        verifyNoInteractions(events);
    }

    @Test void 팀_만들기와_나가기는_이벤트를_발행하지_않는다() {
        teamExists();
        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.empty());
        when(codes.next()).thenReturn("AAAAAAAA");
        doAnswer(call -> {
            ((TeamWrite) call.getArgument(0)).setId(TEAM);
            return null;
        }).when(mapper).insertTeam(any());

        teams.create(ME, "팀");

        when(mapper.findTeamIdByUser(ME)).thenReturn(Optional.of(TEAM));
        when(mapper.countMembers(TEAM)).thenReturn(1);
        teams.leave(ME);

        verifyNoInteractions(events);
    }

}
