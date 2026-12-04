package com.ssafy.jobslab.domain.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.team.dto.TeamDtos;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.MemberRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamRow;
import com.ssafy.jobslab.domain.team.dto.TeamDtos.TeamWrite;
import com.ssafy.jobslab.domain.team.mapper.TeamMapper;
import com.ssafy.jobslab.domain.team.service.InviteCodeGenerator;
import com.ssafy.jobslab.domain.team.service.TeamService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * DB 없이 TeamService 의 분기를 본다. 실제 DB 로는 만들기 어려운 상황(초대 코드 UNIQUE 충돌, 합류 UNIQUE 위반)을 매퍼 가짜로 일으킨다.
 * 동시 실행은 TeamConcurrencyTest 가 실제 트랜잭션으로 본다.
 */
class TeamServiceTest {

    final TeamMapper mapper = mock(TeamMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final InviteCodeGenerator codes = mock(InviteCodeGenerator.class);
    final TeamService service = new TeamService(mapper, userLock, codes, mock(ApplicationEventPublisher.class));

    void teamExists(long id, String code) {
        when(mapper.findTeam(id)).thenReturn(Optional.of(new TeamRow(id, "팀", code)));
        when(mapper.findMembers(id)).thenReturn(List.of(new MemberRow(1L, "가")));
    }

    @Test void 초대_코드가_겹치면_새_코드를_만들어_다시_넣는다() {
        when(mapper.findTeamIdByUser(1L)).thenReturn(Optional.empty());
        when(codes.next()).thenReturn("AAAAAAAA", "BBBBBBBB");
        doAnswer(call -> {
            TeamWrite write = call.getArgument(0);
            if (write.getInviteCode().equals("AAAAAAAA")) throw new DuplicateKeyException("invite_code 겹침");
            write.setId(7L);
            return null;
        }).when(mapper).insertTeam(any());
        teamExists(7L, "BBBBBBBB");

        var team = service.create(1L, "  팀  ");

        assertThat(team.inviteCode()).isEqualTo("BBBBBBBB");
        verify(mapper, times(2)).insertTeam(any());
        verify(mapper).insertMember(7L, 1L);
        verify(userLock).lock(1L);
    }

    @Test void 코드를_열_번_만들어도_모두_겹치면_서버_오류로_멈추고_팀원을_넣지_않는다() {
        when(mapper.findTeamIdByUser(1L)).thenReturn(Optional.empty());
        when(codes.next()).thenReturn("AAAAAAAA");
        doThrow(new DuplicateKeyException("invite_code 겹침")).when(mapper).insertTeam(any());

        assertThatThrownBy(() -> service.create(1L, "팀")).isInstanceOf(IllegalStateException.class);

        verify(mapper, times(10)).insertTeam(any());
        verify(mapper, never()).insertMember(anyLong(), anyLong());
    }

    @Test void 만들기에서_팀원_UNIQUE_위반은_409_ALREADY_IN_TEAM() {
        when(mapper.findTeamIdByUser(1L)).thenReturn(Optional.empty());
        when(codes.next()).thenReturn("AAAAAAAA");
        doAnswer(call -> { ((TeamWrite) call.getArgument(0)).setId(7L); return null; }).when(mapper).insertTeam(any());
        doThrow(new DuplicateKeyException("team_member.user_id")).when(mapper).insertMember(7L, 1L);

        assertThatThrownBy(() -> service.create(1L, "팀")).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(e.getCode()).isEqualTo("ALREADY_IN_TEAM");
        });
    }

    @Test void 합류에서_동시에_두_번_들어가_UNIQUE_위반이_나도_409_ALREADY_IN_TEAM() {
        when(mapper.findTeamIdByUser(1L)).thenReturn(Optional.empty());
        when(mapper.lockTeamByCode("ABCDEFGH")).thenReturn(Optional.of(new TeamRow(7L, "팀", "ABCDEFGH")));
        when(mapper.countMembers(7L)).thenReturn(1);
        doThrow(new DuplicateKeyException("team_member.user_id")).when(mapper).insertMember(7L, 1L);

        assertThatThrownBy(() -> service.join(1L, "abcdefgh")).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(e.getCode()).isEqualTo("ALREADY_IN_TEAM");
        });
    }

    @Test void 정원이_찬_팀은_합류를_막고_한_자리_남으면_넣는다() {
        when(mapper.findTeamIdByUser(1L)).thenReturn(Optional.empty());
        when(mapper.lockTeamByCode("ABCDEFGH")).thenReturn(Optional.of(new TeamRow(7L, "팀", "ABCDEFGH")));
        teamExists(7L, "ABCDEFGH");
        when(mapper.countMembers(7L)).thenReturn(TeamDtos.MAX_MEMBERS);

        assertThatThrownBy(() -> service.join(1L, "ABCDEFGH")).isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("TEAM_FULL"));
        verify(mapper, never()).insertMember(anyLong(), anyLong());

        when(mapper.countMembers(7L)).thenReturn(TeamDtos.MAX_MEMBERS - 1);
        service.join(1L, "ABCDEFGH");
        verify(mapper).insertMember(7L, 1L);
    }

    @Test void 공유에서_UNIQUE_위반은_409_ALREADY_SHARED() {
        when(mapper.findTeamIdByUser(1L)).thenReturn(Optional.of(7L));
        when(mapper.lockOwnedExperience(5L, 1L)).thenReturn(Optional.of(5L));
        when(mapper.countShare(7L, 5L)).thenReturn(0);
        doThrow(new DuplicateKeyException("team_share PK")).when(mapper).insertShare(7L, 5L);

        assertThatThrownBy(() -> service.share(1L, 5L)).isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("ALREADY_SHARED"));
    }

    @Test void 초대_코드는_헷갈리는_글자_없이_8자이고_32종_글자에서_고르게_나온다() {
        var generator = new InviteCodeGenerator();
        Set<String> seen = new HashSet<>();
        Set<Character> letters = new HashSet<>();
        for (int i = 0; i < 5000; i++) {
            String code = generator.next();
            assertThat(code).hasSize(TeamDtos.CODE_LENGTH).matches("[A-HJ-NP-Z2-9]{8}").doesNotContainPattern("[01OI]");
            seen.add(code);
            code.chars().forEach(ch -> letters.add((char) ch));
        }
        assertThat(TeamDtos.CODE_ALPHABET).hasSize(32).doesNotContainPattern("[01OI]");
        assertThat(letters).hasSize(32); // 5000 × 8 번 뽑아 32종이 모두 한 번 이상 나온다
        assertThat(seen).hasSize(5000);  // 32^8 가지에서 5000개가 겹치지 않는다
    }

}
