package com.ssafy.jobslab.domain.admin.dto;

import java.time.LocalDate;
import java.util.List;

/** GET /api/admin/dashboard 응답. 숫자 집계만 담고 회원·프롬프트·응답 본문은 담지 않는다. */
public final class AdminDashboardDtos {

	private AdminDashboardDtos() {
	}

	/** 오늘의 AI 호출 집계(ai_call_log). 입력·출력 토큰은 따로 저장하지 않아 합계(totalTokens)만 있다. avgLatencyMs 는 호출이 없으면 null. */
	public record AiToday(long calls, long totalTokens, long errors, double errorRate, Long avgLatencyMs) {
	}

	/** 날짜별 AI 호출 수. 호출이 없는 날도 0 으로 채운다. */
	public record DailyCalls(LocalDate date, long calls) {
	}

	/**
	 * 운영자가 처리할 일의 건수. pendingReviews 는 검수 대기 요구 역량, failedExtracts·waitingExtracts 는 공고 목록의
	 * extractStatus=FAILED·NONE 과 같은 조건의 공고, missingSummaries 는 본문이 있는데 AI 요약이 없는 공고 수.
	 */
	public record Todo(long pendingReviews, long failedExtracts, long waitingExtracts, long missingSummaries) {
	}

	/** date 는 Asia/Seoul 기준 오늘. activeUsersToday 는 오늘 AI 작업을 요청한 서로 다른 회원 수. */
	public record Dashboard(LocalDate date, long totalUsers, long newUsersToday, long activeUsersToday, AiToday aiToday,
			List<DailyCalls> dailyCalls, Todo todo) {
	}

}
