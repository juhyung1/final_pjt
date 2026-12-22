package com.ssafy.jobslab.domain.application.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationItem;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.ApplicationRow;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.PutRequest;
import com.ssafy.jobslab.domain.application.dto.ApplicationDtos.Saved;
import com.ssafy.jobslab.domain.application.mapper.ApplicationMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 잠금 순서와 "어디까지 읽고 멈추는가", 서울 날짜 기준 마감 여부를 확인한다 (GithubLinkLockOrderTest 와 같은 방식).
 * <p>
 * 변경 경로(PUT·DELETE)는 모두 users 행을 먼저 잠근다. PUT 은 그다음 공고를 확인하고 내 행을 잠근다. 탈퇴(WithdrawalService)도 users 를
 * 먼저 잠그므로 거꾸로 잡는 곳이 없다. H2 는 FK 공유 잠금과 교착을 그대로 만들지 못하므로 "어떤 순서로 잠그는가"를 직접 본다.
 * 실제 동시 실행은 ApplicationConcurrencyTest 와 변경 기록의 MySQL 확인에 있다. 값이 틀리면 잠금도 DB 도 부르지 않는다.
 * 시계는 UTC 2026-12-02 15:30 (= 서울 2026-12-03 00:30)으로 고정한다. UTC 날짜로 계산했다면 12-02 마감 공고가 아직 유효로 나올 시각이다.
 */
class ApplicationServiceTest {

    static final long ME = 1L;
    static final long POSTING = 20L;
    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-02T15:30:00Z"), SEOUL);
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 3, 0, 30);

    final ApplicationMapper mapper = mock(ApplicationMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final ApplicationService service = new ApplicationService(mapper, userLock, CLOCK);

    static ApplicationRow row(long id, String status, LocalDate expiresAt) {
        return new ApplicationRow(id, POSTING, "제목", "회사", expiresAt, status, null, null, NOW, null);
    }

    static PutRequest request(String status, String memo, String appliedAt) { return new PutRequest(status, memo, appliedAt); }

    static void assertApiError(Runnable call, HttpStatus status, String code) {
        assertThatThrownBy(call::run).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(status);
            assertThat(e.getCode()).isEqualTo(code);
        });
    }

    @Test void 처음_저장은_users_공고_내_행_넣기_조회_순이고_201_대상이다() {
        when(mapper.postingExists(POSTING)).thenReturn(true);
        when(mapper.lockApplication(ME, POSTING)).thenReturn(Optional.empty());
        when(mapper.findByPosting(ME, POSTING)).thenReturn(Optional.of(row(5L, "APPLIED", null)));

        Saved saved = service.put(ME, POSTING, request("APPLIED", "메모", "2026-12-01"));

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).postingExists(POSTING);
        order.verify(mapper).lockApplication(ME, POSTING);
        order.verify(mapper).insertApplication(ME, POSTING, "APPLIED", "메모", LocalDateTime.of(2026, 12, 1, 0, 0), NOW);
        order.verify(mapper).findByPosting(ME, POSTING);
        verify(mapper, never()).updateApplication(anyLong(), anyLong(), anyString(), any(), any(), any());
        assertThat(saved.created()).isTrue();
        assertThat(saved.application().id()).isEqualTo(5L);
    }

    @Test void 이미_있으면_넣지_않고_그_행을_바꾸며_200_대상이다() {
        when(mapper.postingExists(POSTING)).thenReturn(true);
        when(mapper.lockApplication(ME, POSTING)).thenReturn(Optional.of(5L));
        when(mapper.findByPosting(ME, POSTING)).thenReturn(Optional.of(row(5L, "OFFER", null)));

        Saved saved = service.put(ME, POSTING, request("OFFER", "  ", null));

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockApplication(ME, POSTING);
        // 메모가 공백이면 null, 지원일이 없으면 null
        order.verify(mapper).updateApplication(5L, ME, "OFFER", null, null, NOW);
        verify(mapper, never()).insertApplication(anyLong(), anyLong(), anyString(), any(), any(), any());
        assertThat(saved.created()).isFalse();
    }

    @Test void 값이_틀리면_잠금도_DB도_부르지_않는다() {
        for (PutRequest bad : List.of(request(null, null, null), request("HIRED", null, null), request("applied", null, null),
                request("APPLIED", null, "2026-13-01"), request("APPLIED", null, "1999-12-31"), request("PLANNED", null, "2026-12-01"))) {
            assertThatThrownBy(() -> service.put(ME, POSTING, bad)).isInstanceOfSatisfying(ApiException.class,
                    e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        }
        verifyNoInteractions(userLock, mapper);
    }

    @Test void 회원이_아니면_users_잠금에서_멈추고_다른_테이블은_읽지_않는다() {
        doThrow(new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.")).when(userLock).lock(ME);

        assertApiError(() -> service.put(ME, POSTING, request("APPLIED", null, null)), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
        assertApiError(() -> service.delete(ME, POSTING), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        verifyNoInteractions(mapper);
    }

    @Test void 없는_공고면_404에서_멈추고_내_행을_잠그거나_넣지_않는다() {
        when(mapper.postingExists(POSTING)).thenReturn(false);

        assertApiError(() -> service.put(ME, POSTING, request("APPLIED", null, null)), HttpStatus.NOT_FOUND, "POSTING_NOT_FOUND");

        verify(mapper, never()).lockApplication(anyLong(), anyLong());
        verify(mapper, never()).insertApplication(anyLong(), anyLong(), anyString(), any(), any(), any());
    }

    @Test void 넣는_순간_공고가_지워져_FK_오류가_나면_500이_아니라_404이다() {
        when(mapper.postingExists(POSTING)).thenReturn(true, false);
        when(mapper.lockApplication(ME, POSTING)).thenReturn(Optional.empty());
        doThrow(new DataIntegrityViolationException("FK")).when(mapper).insertApplication(anyLong(), anyLong(), anyString(), any(), any(), any());

        assertApiError(() -> service.put(ME, POSTING, request("APPLIED", null, null)), HttpStatus.NOT_FOUND, "POSTING_NOT_FOUND");
    }

    @Test void 공고가_그대로인데_무결성_오류가_나면_삼키지_않고_다시_던진다() {
        when(mapper.postingExists(POSTING)).thenReturn(true);
        when(mapper.lockApplication(ME, POSTING)).thenReturn(Optional.empty());
        doThrow(new DataIntegrityViolationException("다른 원인")).when(mapper).insertApplication(anyLong(), anyLong(), anyString(), any(), any(), any());

        assertThatThrownBy(() -> service.put(ME, POSTING, request("APPLIED", null, null))).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test void 삭제는_users_잠금_뒤_지우기만_하고_공고나_행을_읽지_않는다() {
        service.delete(ME, POSTING);

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).deleteApplication(ME, POSTING);
        verify(mapper, never()).postingExists(anyLong());
        verify(mapper, never()).lockApplication(anyLong(), anyLong());
    }

    @Test void 조회와_목록은_잠금을_잡지_않는다() {
        when(mapper.findByPosting(ME, POSTING)).thenReturn(Optional.of(row(5L, "APPLIED", null)));
        when(mapper.findPage(ME, null, 0, 20)).thenReturn(List.of(row(5L, "APPLIED", null)));
        when(mapper.countByUser(ME, null)).thenReturn(1L);

        assertThat(service.get(ME, POSTING).id()).isEqualTo(5L);
        PageResponse<ApplicationItem> page = service.list(ME, null, 0, 20);
        assertThat(page.content()).hasSize(1);
        assertThat(page.totalElements()).isEqualTo(1L);

        verifyNoInteractions(userLock);
    }

    @Test void 조회에서_행이_없으면_공고가_있는지로_404_코드를_가른다() {
        when(mapper.findByPosting(ME, POSTING)).thenReturn(Optional.empty());
        when(mapper.postingExists(POSTING)).thenReturn(true, false);

        assertApiError(() -> service.get(ME, POSTING), HttpStatus.NOT_FOUND, "APPLICATION_NOT_FOUND");
        assertApiError(() -> service.get(ME, POSTING), HttpStatus.NOT_FOUND, "POSTING_NOT_FOUND");
    }

    @Test void 마감_여부는_서울_오늘_기준이다() {
        when(mapper.findPage(ME, null, 0, 20)).thenReturn(List.of(
                row(1L, "PLANNED", LocalDate.of(2026, 12, 2)),   // 서울 어제 → 마감
                row(2L, "PLANNED", LocalDate.of(2026, 12, 3)),   // 서울 오늘 → 마감 아님
                row(3L, "PLANNED", null)));                      // 마감일 없음 → 마감 아님
        when(mapper.countByUser(ME, null)).thenReturn(3L);

        List<ApplicationItem> items = service.list(ME, null, 0, 20).content();

        assertThat(items).extracting(ApplicationItem::expired).containsExactly(true, false, false);
    }

    @Test void 목록의_쪽과_상태_검사는_DB를_부르기_전에_한다() {
        for (int[] bad : new int[][] { { -1, 20 }, { 0, 0 }, { 0, 51 }, { Integer.MAX_VALUE, 2 } }) {
            assertApiError(() -> service.list(ME, null, bad[0], bad[1]), HttpStatus.BAD_REQUEST, "INVALID_PAGE");
        }
        assertApiError(() -> service.list(ME, "HIRED", 0, 20), HttpStatus.BAD_REQUEST, "INVALID_STATUS");
        verifyNoInteractions(mapper);
    }

    @Test void 빈_상태는_거르지_않는_것이고_받은_상태는_그대로_넘긴다() {
        when(mapper.findPage(ME, null, 0, 20)).thenReturn(List.of());
        when(mapper.countByUser(ME, null)).thenReturn(0L);
        when(mapper.findPage(ME, "OFFER", 40, 20)).thenReturn(List.of());
        when(mapper.countByUser(ME, "OFFER")).thenReturn(0L);

        service.list(ME, " ", 0, 20);
        service.list(ME, "OFFER", 2, 20);

        verify(mapper).findPage(ME, null, 0, 20);
        verify(mapper).findPage(ME, "OFFER", 40, 20);
    }

}
