package com.ssafy.jobslab.domain.schedule.service;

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

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.domain.analysis.service.AnalysisInputLock;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleItem;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleListResponse;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleRow;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleWrite;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.WriteRequest;
import com.ssafy.jobslab.domain.schedule.mapper.ScheduleMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 잠금 순서와 "어디까지 읽고 멈추는가", 개수 한도, 범위 검사를 확인한다 (ApplicationServiceTest 와 같은 방식).
 * <p>
 * 변경 경로(POST·PATCH·DELETE)는 모두 users 행을 먼저 잠근다. 만들기는 그다음 공고와 개수를 확인하고, 바꾸기는 내 일정 행을 잠근다.
 * 탈퇴(WithdrawalService)도 users 를 먼저 잠그므로 거꾸로 잡는 곳이 없다. H2 는 FK 공유 잠금과 교착을 그대로 만들지 못하므로
 * "어떤 순서로 잠그는가"를 직접 본다. 실제 동시 실행은 ScheduleConcurrencyTest 와 변경 기록의 MySQL 확인에 있다. 값이 틀리면 잠금도 DB 도 부르지 않는다.
 */
class ScheduleServiceTest {

    static final long ME = 1L;
    static final long POSTING = 20L;
    static final long ID = 5L;
    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
    static final Clock CLOCK = Clock.fixed(Instant.parse("2026-12-02T15:30:00Z"), SEOUL);
    static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 3, 0, 30);

    final ScheduleMapper mapper = mock(ScheduleMapper.class);
    final AnalysisInputLock userLock = mock(AnalysisInputLock.class);
    final ScheduleService service = new ScheduleService(mapper, userLock, CLOCK);

    static ScheduleRow row(long id, LocalTime time) {
        return new ScheduleRow(id, "ETC", "제목", LocalDate.of(2026, 12, 10), time, null, null, null, null, null);
    }

    static WriteRequest request(String type, String title, String date, String time, String memo, Long postingId) {
        return new WriteRequest(type, title, date, time, memo, postingId);
    }

    static WriteRequest simple() { return request("ETC", "제목", "2026-12-10", null, null, null); }

    static void assertApiError(Runnable call, HttpStatus status, String code) {
        assertThatThrownBy(call::run).isInstanceOfSatisfying(ApiException.class, e -> {
            assertThat(e.getStatus()).isEqualTo(status);
            assertThat(e.getCode()).isEqualTo(code);
        });
    }

    /** insertSchedule 이 id 를 채우는 것(MyBatis 의 useGeneratedKeys)을 흉내 낸다. */
    void insertGivesId(long id) {
        doAnswer(inv -> { ((ScheduleWrite) inv.getArgument(0)).setId(id); return null; }).when(mapper).insertSchedule(any());
    }

    // ================= 만들기 =================

    @Test void 만들기는_users_공고_개수_넣기_조회_순이다() {
        when(mapper.postingExists(POSTING)).thenReturn(true);
        when(mapper.countByUser(ME)).thenReturn(0L);
        insertGivesId(ID);
        when(mapper.findOne(ID, ME)).thenReturn(Optional.of(row(ID, LocalTime.of(14, 30))));

        ScheduleItem created = service.create(ME, request("INTERVIEW", "  면접  ", "2026-12-10", "14:30", "  메모 ", POSTING));

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).postingExists(POSTING);
        order.verify(mapper).countByUser(ME);
        order.verify(mapper).insertSchedule(any());
        order.verify(mapper).findOne(ID, ME);
        assertThat(created.id()).isEqualTo(ID);

        ArgumentCaptor<ScheduleWrite> captor = ArgumentCaptor.forClass(ScheduleWrite.class);
        verify(mapper).insertSchedule(captor.capture());
        ScheduleWrite write = captor.getValue();
        assertThat(write.getUserId()).isEqualTo(ME);
        assertThat(write.getPostingId()).isEqualTo(POSTING);
        assertThat(write.getType()).isEqualTo("INTERVIEW");
        // 제목·메모는 앞뒤 공백을 지운다. 날짜·시각은 그대로 저장하고 서울 시각은 만든 시각에만 쓴다
        assertThat(write.getTitle()).isEqualTo("면접");
        assertThat(write.getMemo()).isEqualTo("메모");
        assertThat(write.getScheduleDate()).isEqualTo(LocalDate.of(2026, 12, 10));
        assertThat(write.getScheduleTime()).isEqualTo(LocalTime.of(14, 30));
        assertThat(write.getNow()).isEqualTo(NOW);
    }

    @Test void 공고를_연결하지_않으면_공고를_확인하지_않고_빈_메모와_시각은_null이다() {
        when(mapper.countByUser(ME)).thenReturn(0L);
        insertGivesId(ID);
        when(mapper.findOne(ID, ME)).thenReturn(Optional.of(row(ID, null)));

        service.create(ME, request("ETC", "제목", "2026-12-10", "  ", "   ", null));

        verify(mapper, never()).postingExists(anyLong());
        ArgumentCaptor<ScheduleWrite> captor = ArgumentCaptor.forClass(ScheduleWrite.class);
        verify(mapper).insertSchedule(captor.capture());
        assertThat(captor.getValue().getPostingId()).isNull();
        assertThat(captor.getValue().getMemo()).isNull();
        assertThat(captor.getValue().getScheduleTime()).isNull();
    }

    @Test void 값이_틀리면_잠금도_DB도_부르지_않는다() {
        for (WriteRequest bad : List.of(request(null, "t", "2026-12-10", null, null, null), request("MEETING", "t", "2026-12-10", null, null, null),
                request("etc", "t", "2026-12-10", null, null, null), request("ETC", "t", null, null, null, null),
                request("ETC", "t", "2026-13-01", null, null, null), request("ETC", "t", "1999-12-31", null, null, null),
                request("ETC", "t", "2101-01-01", null, null, null), request("ETC", "t", "2026-12-10", "24:00", null, null),
                request("ETC", "t", "2026-12-10", "9:30", null, null))) {
            assertThatThrownBy(() -> service.create(ME, bad)).isInstanceOfSatisfying(ApiException.class,
                    e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
            assertThatThrownBy(() -> service.update(ME, ID, bad)).isInstanceOfSatisfying(ApiException.class,
                    e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
        }
        verifyNoInteractions(userLock, mapper);
    }

    @Test void 회원이_아니면_users_잠금에서_멈추고_다른_테이블은_읽지_않는다() {
        doThrow(new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "로그인이 필요해요.")).when(userLock).lock(ME);

        assertApiError(() -> service.create(ME, simple()), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
        assertApiError(() -> service.update(ME, ID, simple()), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");
        assertApiError(() -> service.delete(ME, ID), HttpStatus.UNAUTHORIZED, "UNAUTHORIZED");

        verifyNoInteractions(mapper);
    }

    @Test void 없는_공고면_404에서_멈추고_개수를_세거나_넣지_않는다() {
        when(mapper.postingExists(POSTING)).thenReturn(false);

        assertApiError(() -> service.create(ME, request("ETC", "t", "2026-12-10", null, null, POSTING)), HttpStatus.NOT_FOUND, "POSTING_NOT_FOUND");

        verify(mapper, never()).countByUser(anyLong());
        verify(mapper, never()).insertSchedule(any());
    }

    @Test void 이미_500건이면_409에서_멈추고_499건이면_넣는다() {
        when(mapper.countByUser(ME)).thenReturn(500L);
        assertApiError(() -> service.create(ME, simple()), HttpStatus.CONFLICT, "SCHEDULE_LIMIT");
        verify(mapper, never()).insertSchedule(any());

        when(mapper.countByUser(ME)).thenReturn(499L);
        insertGivesId(ID);
        when(mapper.findOne(ID, ME)).thenReturn(Optional.of(row(ID, null)));
        assertThat(service.create(ME, simple()).id()).isEqualTo(ID);
        verify(mapper).insertSchedule(any());
    }

    @Test void 넣는_순간_공고가_지워져_FK_오류가_나면_500이_아니라_404이다() {
        when(mapper.postingExists(POSTING)).thenReturn(true, false);
        when(mapper.countByUser(ME)).thenReturn(0L);
        doThrow(new DataIntegrityViolationException("FK")).when(mapper).insertSchedule(any());

        assertApiError(() -> service.create(ME, request("ETC", "t", "2026-12-10", null, null, POSTING)), HttpStatus.NOT_FOUND, "POSTING_NOT_FOUND");
    }

    @Test void 공고가_그대로인데_무결성_오류가_나면_삼키지_않고_다시_던진다() {
        when(mapper.postingExists(POSTING)).thenReturn(true);
        when(mapper.countByUser(ME)).thenReturn(0L);
        doThrow(new DataIntegrityViolationException("다른 원인")).when(mapper).insertSchedule(any());

        assertThatThrownBy(() -> service.create(ME, request("ETC", "t", "2026-12-10", null, null, POSTING))).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test void 공고_없이_만드는_중_무결성_오류는_공고_탓이_아니라서_그대로_던진다() {
        when(mapper.countByUser(ME)).thenReturn(0L);
        doThrow(new DataIntegrityViolationException("다른 원인")).when(mapper).insertSchedule(any());

        assertThatThrownBy(() -> service.create(ME, simple())).isInstanceOf(DataIntegrityViolationException.class);
        verify(mapper, never()).postingExists(anyLong());
    }

    // ================= 바꾸기 =================

    @Test void 바꾸기는_users_내_행_공고_바꾸기_조회_순이다() {
        when(mapper.lockSchedule(ID, ME)).thenReturn(Optional.of(ID));
        when(mapper.postingExists(POSTING)).thenReturn(true);
        when(mapper.findOne(ID, ME)).thenReturn(Optional.of(row(ID, null)));

        service.update(ME, ID, request("DEADLINE", " 제목 ", "2026-12-11", "09:05", "", POSTING));

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).lockSchedule(ID, ME);
        order.verify(mapper).postingExists(POSTING);
        order.verify(mapper).updateSchedule(ID, ME, POSTING, "DEADLINE", "제목", LocalDate.of(2026, 12, 11), LocalTime.of(9, 5), null, NOW);
        order.verify(mapper).findOne(ID, ME);
        verify(mapper, never()).countByUser(anyLong());
        verify(mapper, never()).insertSchedule(any());
    }

    @Test void 남의_일정이거나_없으면_404에서_멈추고_공고를_확인하거나_바꾸지_않는다() {
        when(mapper.lockSchedule(ID, ME)).thenReturn(Optional.empty());

        assertApiError(() -> service.update(ME, ID, request("ETC", "t", "2026-12-10", null, null, POSTING)), HttpStatus.NOT_FOUND, "SCHEDULE_NOT_FOUND");

        verify(mapper, never()).postingExists(anyLong());
        verify(mapper, never()).updateSchedule(anyLong(), anyLong(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test void 바꾸는_순간_공고가_지워져_FK_오류가_나면_404이다() {
        when(mapper.lockSchedule(ID, ME)).thenReturn(Optional.of(ID));
        when(mapper.postingExists(POSTING)).thenReturn(true, false);
        doThrow(new DataIntegrityViolationException("FK")).when(mapper).updateSchedule(anyLong(), anyLong(), any(), any(), any(), any(), any(), any(), any());

        assertApiError(() -> service.update(ME, ID, request("ETC", "t", "2026-12-10", null, null, POSTING)), HttpStatus.NOT_FOUND, "POSTING_NOT_FOUND");
    }

    // ================= 지우기 =================

    @Test void 지우기는_users_잠금_뒤_내_행만_지우고_없으면_404이다() {
        when(mapper.deleteSchedule(ID, ME)).thenReturn(1, 0);

        service.delete(ME, ID);
        assertApiError(() -> service.delete(ME, ID), HttpStatus.NOT_FOUND, "SCHEDULE_NOT_FOUND");

        InOrder order = inOrder(userLock, mapper);
        order.verify(userLock).lock(ME);
        order.verify(mapper).deleteSchedule(ID, ME);
    }

    // ================= 목록 =================

    @Test void 목록은_잠금을_잡지_않고_시각을_HH_mm으로_돌려준다() {
        when(mapper.findRange(ME, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31))).thenReturn(List.of(row(1L, LocalTime.of(9, 5, 30)), row(2L, null)));

        ScheduleListResponse list = service.list(ME, "2026-12-01", " 2026-12-31 ");

        assertThat(list.items()).extracting(ScheduleItem::scheduleTime).containsExactly("09:05", null);
        verifyNoInteractions(userLock);
    }

    @Test void 범위가_틀리면_DB를_부르기_전에_400_INVALID_DATE_RANGE이다() {
        String[][] bad = { { null, "2026-12-31" }, { "2026-12-01", null }, { "", "" }, { "2026-12-01", "내일" }, { "2026-02-30", "2026-03-01" },
                { "2026-12-31", "2026-12-01" }, { "2026-01-01", "2027-01-02" }, { "1999-12-31", "2000-01-02" }, { "2100-12-30", "2101-01-01" } };
        for (String[] range : bad) {
            assertApiError(() -> service.list(ME, range[0], range[1]), HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE");
        }
        verifyNoInteractions(mapper, userLock);
    }

    @Test void 범위는_366일까지_받는다() {
        when(mapper.findRange(anyLong(), any(), any())).thenReturn(List.of());

        service.list(ME, "2028-01-01", "2028-12-31");   // 윤년 366일
        service.list(ME, "2026-12-31", "2026-12-31");   // 하루
        assertApiError(() -> service.list(ME, "2028-01-01", "2029-01-01"), HttpStatus.BAD_REQUEST, "INVALID_DATE_RANGE");

        verify(mapper).findRange(ME, LocalDate.of(2028, 1, 1), LocalDate.of(2028, 12, 31));
        verify(mapper).findRange(ME, LocalDate.of(2026, 12, 31), LocalDate.of(2026, 12, 31));
    }

}
