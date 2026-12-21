package com.ssafy.jobslab.domain.share;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse.ScoreResponse;
import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.analysis.service.AnalysisService;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.CreatedShare;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.PublicShareRow;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareLock;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRequest;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareWrite;
import com.ssafy.jobslab.domain.share.mapper.ShareMapper;
import com.ssafy.jobslab.domain.share.service.ShareService;
import com.ssafy.jobslab.domain.share.service.ShareTokens;
import com.ssafy.jobslab.domain.share.service.SharedViewService;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 잠금 순서와 공개 조회의 "어디까지 읽고 멈추는가"를 확인한다 (TeamLockOrderTest 와 같은 방식).
 * <p>
 * 변경 경로(만들기·다시 만들기·회수)는 모두 users 행 → share_link 행 순으로만 잠근다. 탈퇴(WithdrawalService)도 users 를 먼저
 * 잠그고 share_link 를 지우므로 거꾸로 잡는 곳이 없다. H2 는 FK 공유 잠금과 교착을 그대로 만들지 못하므로 실제 DB 대신
 * "어떤 순서로 잠그는가"를 직접 본다. 실제 동시 실행은 ShareConcurrencyTest 와 변경 기록의 MySQL 확인에 있다.
 * 공개 조회는 users 를 잠그지 않고, 형식이 틀린 값은 DB 를 한 번도 부르지 않는다.
 */
class ShareLockOrderTest {

    static final long ME = 1L;
    static final long ANALYSIS = 10L;
    static final long ROLE = 1L;
    static final long SHARE = 55L;

    final ShareMapper mapper = mock(ShareMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final AnalysisService analyses = mock(AnalysisService.class);
    final ShareService shares = new ShareService(mapper, userLock, analyses, new com.ssafy.jobslab.domain.share.service.ShareTokenCipher(""));
    final SharedViewService views = new SharedViewService(mapper, analyses);

    AnalysisResponse analysis(String status) {
        return new AnalysisResponse(ANALYSIS, status, LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 14), null, "f1", "v1",
                LocalDateTime.of(2026, 11, 14, 10, 0), List.of(new ScoreResponse(ROLE, "백엔드", 35.7, 68.8, 2, 2, "EXPAND_EXPERIENCE", null)));
    }

    void insertGivesId(long id) {
        doAnswer(call -> {
            ShareWrite write = call.getArgument(0);
            write.setId(id);
            return null;
        }).when(mapper).insertShare(any());
    }

    @Test void 만들기는_users_분석_열린_개수_넣기_순이다() {
        when(analyses.getAnalysis(ME, ANALYSIS)).thenReturn(analysis("CURRENT"));
        insertGivesId(77L);

        CreatedShare created = shares.create(ME, new ShareRequest(ANALYSIS, ROLE, true, false, null));

        InOrder order = inOrder(userLock, analyses, mapper);
        order.verify(userLock).lock(ME);
        order.verify(analyses).getAnalysis(ME, ANALYSIS);
        order.verify(mapper).countOpen(org.mockito.ArgumentMatchers.eq(ME), any());
        order.verify(mapper).insertShare(any());
        assertThat(created.id()).isEqualTo(77L);
        assertThat(created.token()).hasSize(43);
    }

    @Test void 다시_만들기는_users_share_행_분석_회수_열린_개수_넣기_순이다() {
        when(mapper.lockShare(SHARE, ME)).thenReturn(Optional.of(new ShareLock(SHARE, ANALYSIS, ROLE, true, true)));
        when(analyses.getAnalysis(ME, ANALYSIS)).thenReturn(analysis("CURRENT"));
        insertGivesId(78L);

        shares.renew(ME, SHARE, null);

        InOrder order = inOrder(userLock, mapper, analyses);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockShare(SHARE, ME);
        order.verify(analyses).getAnalysis(ME, ANALYSIS);
        // 옛 행을 먼저 회수한 뒤 열린 개수를 센다: 열린 5개 중 하나를 다시 만드는 것은 한도에 걸리지 않는다
        order.verify(mapper).revokeReplaced(org.mockito.ArgumentMatchers.eq(SHARE), any());
        order.verify(mapper).countOpen(org.mockito.ArgumentMatchers.eq(ME), any());
        order.verify(mapper).insertShare(any());
    }

    @Test void 다시_만들기는_옛_설정을_그대로_넘긴다() {
        when(mapper.lockShare(SHARE, ME)).thenReturn(Optional.of(new ShareLock(SHARE, ANALYSIS, ROLE, true, true)));
        when(analyses.getAnalysis(ME, ANALYSIS)).thenReturn(analysis("STALE"));
        org.mockito.ArgumentCaptor<ShareWrite> captor = org.mockito.ArgumentCaptor.forClass(ShareWrite.class);
        insertGivesId(78L);

        shares.renew(ME, SHARE, 30);

        verify(mapper).insertShare(captor.capture());
        ShareWrite write = captor.getValue();
        assertThat(write.getSnapshotId()).isEqualTo(ANALYSIS);
        assertThat(write.getJobRoleId()).isEqualTo(ROLE);
        assertThat(write.isIncludeExperiences()).isTrue();
        assertThat(write.isShowNickname()).isTrue();
        assertThat(write.getExpiresAt()).isAfter(write.getCreatedAt().plusDays(29)).isBefore(write.getCreatedAt().plusDays(31));
        assertThat(write.getTokenHash()).hasSize(64).doesNotContain("=");
    }

    @Test void 회수는_users_share_행_회수_순이고_분석을_읽지_않는다() {
        when(mapper.lockShare(SHARE, ME)).thenReturn(Optional.of(new ShareLock(SHARE, ANALYSIS, ROLE, false, false)));

        shares.revoke(ME, SHARE);

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockShare(SHARE, ME);
        order.verify(mapper).revokeIfOpen(org.mockito.ArgumentMatchers.eq(SHARE), any());
        verifyNoInteractions(analyses);
    }

    @Test void 만료_일수가_틀리면_잠그기_전에_400이고_아무것도_읽지_않는다() {
        assertThatThrownBy(() -> shares.create(ME, new ShareRequest(ANALYSIS, ROLE, false, false, 3)))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("INVALID_EXPIRY"));
        assertThatThrownBy(() -> shares.renew(ME, SHARE, 0)).isInstanceOf(ApiException.class);

        verifyNoInteractions(userLock, mapper, analyses);
    }

    @Test void 남의_공유는_users만_잠그고_404이며_회수하거나_넣지_않는다() {
        when(mapper.lockShare(SHARE, ME)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> shares.revoke(ME, SHARE)).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> shares.renew(ME, SHARE, null)).isInstanceOf(ApiException.class);

        verify(mapper, never()).revokeIfOpen(anyLong(), any());
        verify(mapper, never()).insertShare(any());
        verifyNoInteractions(analyses);
    }

    @Test void 새_링크를_못_만들면_넣기까지_가지_않는다_열린_5개() {
        when(mapper.lockShare(SHARE, ME)).thenReturn(Optional.of(new ShareLock(SHARE, ANALYSIS, ROLE, false, false)));
        when(analyses.getAnalysis(ME, ANALYSIS)).thenReturn(analysis("CURRENT"));
        when(mapper.countOpen(org.mockito.ArgumentMatchers.eq(ME), any())).thenReturn(5);

        assertThatThrownBy(() -> shares.renew(ME, SHARE, null)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.CONFLICT);
            assertThat(e.getCode()).isEqualTo("SHARE_LIMIT");
        });
        verify(mapper, never()).insertShare(any());
    }

    // ---- 공개 조회: 어디까지 읽고 멈추나 ----

    /** 서비스가 쓰는 서울 시각. JVM 기본 시간대가 달라도 같은 기준으로 비교한다. */
    static LocalDateTime seoulNow() {
        return LocalDateTime.now(java.time.ZoneId.of("Asia/Seoul"));
    }

    PublicShareRow row(LocalDateTime expiresAt, LocalDateTime revokedAt) {
        return new PublicShareRow(SHARE, ME, ANALYSIS, ROLE, false, false, expiresAt, revokedAt, "닉");
    }

    @Test void 형식이_틀린_토큰은_DB를_한_번도_부르지_않고_404다() {
        for (String bad : new String[] { null, "", "abc", "a".repeat(42), "a".repeat(44), "a".repeat(42) + "=", "a".repeat(42) + "\n" }) {
            assertThatThrownBy(() -> views.view(bad)).isInstanceOfSatisfying(ApiException.class, e -> {
                assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                assertThat(e.getCode()).isEqualTo("SHARE_NOT_FOUND");
            });
        }
        verifyNoInteractions(mapper, analyses, userLock);
    }

    @Test void 회수한_링크는_분석을_읽기_전에_404로_멈춘다() {
        String token = ShareTokens.generate();
        when(mapper.findByTokenHash(ShareTokens.hash(token))).thenReturn(Optional.of(row(seoulNow().plusDays(1), seoulNow())));

        assertThatThrownBy(() -> views.view(token)).isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));

        verifyNoInteractions(analyses);
        verify(mapper, never()).recordView(anyLong(), any());
    }

    @Test void 만료된_링크는_410이고_열람을_세지_않는다() {
        String token = ShareTokens.generate();
        when(mapper.findByTokenHash(ShareTokens.hash(token))).thenReturn(Optional.of(row(seoulNow().minusSeconds(1), null)));

        assertThatThrownBy(() -> views.view(token)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.GONE);
            assertThat(e.getCode()).isEqualTo("SHARE_EXPIRED");
        });

        verifyNoInteractions(analyses);
        verify(mapper, never()).recordView(anyLong(), any());
    }

    @Test void 근거가_지워진_분석은_410_SHARE_UNAVAILABLE이고_열람을_세지_않는다() {
        String token = ShareTokens.generate();
        when(mapper.findByTokenHash(ShareTokens.hash(token))).thenReturn(Optional.of(row(seoulNow().plusDays(1), null)));
        when(analyses.getAnalysis(ME, ANALYSIS)).thenReturn(analysis("INVALIDATED"));

        assertThatThrownBy(() -> views.view(token)).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(HttpStatus.GONE);
            assertThat(e.getCode()).isEqualTo("SHARE_UNAVAILABLE");
        });

        verify(mapper, never()).recordView(anyLong(), any());
        verify(mapper, never()).findSharedExperiences(anyLong(), anyLong());
    }

    @Test void 분석이_지워졌어도_410_SHARE_UNAVAILABLE이다() {
        String token = ShareTokens.generate();
        when(mapper.findByTokenHash(ShareTokens.hash(token))).thenReturn(Optional.of(row(seoulNow().plusDays(1), null)));
        when(analyses.getAnalysis(ME, ANALYSIS)).thenThrow(ApiException.notFound("ANALYSIS_NOT_FOUND", "x"));

        assertThatThrownBy(() -> views.view(token)).isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getCode()).isEqualTo("SHARE_UNAVAILABLE"));
    }

    @Test void 정상_조회는_users를_잠그지_않고_열람_횟수만_올린다_근거_경험은_켠_때만_읽는다() {
        String token = ShareTokens.generate();
        when(mapper.findByTokenHash(ShareTokens.hash(token))).thenReturn(Optional.of(row(seoulNow().plusDays(1), null)));
        when(analyses.getAnalysis(ME, ANALYSIS)).thenReturn(analysis("CURRENT"));

        var response = views.view(token);

        assertThat(response.experiences()).as("끄면 null 이라 키 자체가 없다").isNull();
        assertThat(response.sharedBy()).isEqualTo("익명의 탐색자");
        verify(mapper, never()).findSharedExperiences(anyLong(), anyLong());
        verify(mapper).recordView(org.mockito.ArgumentMatchers.eq(SHARE), any());
        verifyNoInteractions(userLock);
    }

}
