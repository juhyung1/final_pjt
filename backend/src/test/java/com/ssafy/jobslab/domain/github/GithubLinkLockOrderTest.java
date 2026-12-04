package com.ssafy.jobslab.domain.github;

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
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.AddRequest;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkItem;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkRow;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkWrite;
import com.ssafy.jobslab.domain.github.mapper.GithubLinkMapper;
import com.ssafy.jobslab.domain.github.service.GithubLinkService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 잠금 순서와 "어디까지 읽고 멈추는가"를 확인한다 (ShareLockOrderTest 와 같은 방식).
 * <p>
 * 변경 경로(붙이기·떼기)는 모두 users 행을 먼저 잠근다. 붙이기는 그다음 experience 행, 떼기는 evidence_link 행이다.
 * 경험 삭제(ExperienceService)와 탈퇴(WithdrawalService)도 users 를 먼저 잠그고 evidence_link 를 지우므로 거꾸로 잡는 곳이 없다.
 * H2 는 FK 공유 잠금과 교착을 그대로 만들지 못하므로 "어떤 순서로 잠그는가"를 직접 본다. 실제 동시 실행은 GithubLinkConcurrencyTest 와
 * 변경 기록의 MySQL 확인에 있다. 주소 규칙에 안 맞으면 잠금도 DB 도 부르지 않는다.
 */
class GithubLinkLockOrderTest {

    static final long ME = 1L;
    static final long EXPERIENCE = 20L;
    static final long LINK = 55L;
    static final String URL = "https://github.com/octo/hello";

    final GithubLinkMapper mapper = mock(GithubLinkMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final GithubLinkService service = new GithubLinkService(mapper, userLock);

    void insertGivesId(long id) {
        doAnswer(call -> {
            GithubLinkWrite write = call.getArgument(0);
            write.setId(id);
            return null;
        }).when(mapper).insertLink(any());
    }

    @Test void 붙이기는_users_경험_중복_개수_넣기_순이다() {
        when(mapper.lockExperience(EXPERIENCE, ME)).thenReturn(Optional.of(EXPERIENCE));
        insertGivesId(77L);

        GithubLinkItem item = service.add(ME, EXPERIENCE, new AddRequest(URL + ".git"));

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockExperience(EXPERIENCE, ME);
        order.verify(mapper).existsUrl(EXPERIENCE, URL);
        order.verify(mapper).countByExperience(EXPERIENCE);
        order.verify(mapper).insertLink(any());
        assertThat(item.id()).isEqualTo(77L);
        assertThat(item.url()).isEqualTo(URL);
    }

    @Test void 떼기는_users_링크_행_지우기_순이다() {
        when(mapper.lockLink(LINK, ME)).thenReturn(Optional.of(LINK));

        service.remove(ME, LINK);

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockLink(LINK, ME);
        order.verify(mapper).deleteLink(LINK);
    }

    @Test void 주소가_규칙에_안_맞으면_잠금도_DB도_부르지_않는다() {
        for (String bad : List.of("http://github.com/octo/hello", "https://github.com.evil.example/octo/hello", "https://github.com/octo", " ", "x")) {
            assertThatThrownBy(() -> service.add(ME, EXPERIENCE, new AddRequest(bad))).isInstanceOfSatisfying(ApiException.class,
                    e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST); assertThat(e.getCode()).isEqualTo("INVALID_GITHUB_URL"); });
        }
        verifyNoInteractions(userLock, mapper);
    }

    @Test void 회원이_아니면_users_잠금에서_멈추고_다른_테이블은_읽지_않는다() {
        doThrow(new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.")).when(userLock).lock(ME);

        assertThatThrownBy(() -> service.add(ME, EXPERIENCE, new AddRequest(URL))).isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.remove(ME, LINK)).isInstanceOf(ApiException.class);

        verifyNoInteractions(mapper);
    }

    @Test void 남의_경험이면_404에서_멈추고_중복_개수_넣기를_부르지_않는다() {
        when(mapper.lockExperience(EXPERIENCE, ME)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.add(ME, EXPERIENCE, new AddRequest(URL))).isInstanceOfSatisfying(ApiException.class,
                e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND); assertThat(e.getCode()).isEqualTo("EXPERIENCE_NOT_FOUND"); });

        verify(mapper, never()).existsUrl(anyLong(), any());
        verify(mapper, never()).countByExperience(anyLong());
        verify(mapper, never()).insertLink(any());
    }

    @Test void 중복이면_409에서_멈추고_개수를_세지도_넣지도_않는다() {
        when(mapper.lockExperience(EXPERIENCE, ME)).thenReturn(Optional.of(EXPERIENCE));
        when(mapper.existsUrl(EXPERIENCE, URL)).thenReturn(true);

        assertThatThrownBy(() -> service.add(ME, EXPERIENCE, new AddRequest(URL))).isInstanceOfSatisfying(ApiException.class,
                e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT); assertThat(e.getCode()).isEqualTo("ALREADY_LINKED"); });

        verify(mapper, never()).countByExperience(anyLong());
        verify(mapper, never()).insertLink(any());
    }

    @Test void 열_개가_차면_409_LINK_LIMIT에서_멈추고_넣지_않는다() {
        when(mapper.lockExperience(EXPERIENCE, ME)).thenReturn(Optional.of(EXPERIENCE));
        when(mapper.countByExperience(EXPERIENCE)).thenReturn(10);

        assertThatThrownBy(() -> service.add(ME, EXPERIENCE, new AddRequest(URL))).isInstanceOfSatisfying(ApiException.class,
                e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT); assertThat(e.getCode()).isEqualTo("LINK_LIMIT"); });
        verify(mapper, never()).insertLink(any());

        // 아홉 개까지는 붙는다
        when(mapper.countByExperience(EXPERIENCE)).thenReturn(9);
        insertGivesId(5L);
        assertThat(service.add(ME, EXPERIENCE, new AddRequest(URL)).id()).isEqualTo(5L);
    }

    @Test void 남의_링크면_404에서_멈추고_지우지_않는다() {
        when(mapper.lockLink(LINK, ME)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.remove(ME, LINK)).isInstanceOfSatisfying(ApiException.class,
                e -> { assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND); assertThat(e.getCode()).isEqualTo("GITHUB_LINK_NOT_FOUND"); });

        verify(mapper, never()).deleteLink(anyLong());
    }

    @Test void 목록은_잠금을_잡지_않고_경험이_내_것인지만_확인한다() {
        when(mapper.experienceExists(EXPERIENCE, ME)).thenReturn(true);
        when(mapper.findByExperience(EXPERIENCE)).thenReturn(List.of(new GithubLinkRow(1L, "REPO", "octo", "hello", null, URL)));

        assertThat(service.list(ME, EXPERIENCE).items()).hasSize(1);

        verifyNoInteractions(userLock);
        verify(mapper, never()).lockExperience(anyLong(), anyLong());

        when(mapper.experienceExists(EXPERIENCE, ME)).thenReturn(false);
        assertThatThrownBy(() -> service.list(ME, EXPERIENCE)).isInstanceOf(ApiException.class);
    }

}
