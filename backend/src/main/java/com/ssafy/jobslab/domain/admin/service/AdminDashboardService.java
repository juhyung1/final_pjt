package com.ssafy.jobslab.domain.admin.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.admin.dto.AdminDashboardDtos.AiToday;
import com.ssafy.jobslab.domain.admin.dto.AdminDashboardDtos.DailyCalls;
import com.ssafy.jobslab.domain.admin.dto.AdminDashboardDtos.Dashboard;
import com.ssafy.jobslab.domain.admin.mapper.AdminDashboardMapper;

/**
 * 운영자 대시보드(읽기 전용). "오늘"은 일일 AI 한도와 같은 Asia/Seoul 날짜이고,
 * DB 시각(created_at)은 서울 시각으로 저장돼 있어 그대로 비교한다(AiJobService.countJobsSince 와 같은 방식).
 */
@Service
@Transactional(readOnly = true)
public class AdminDashboardService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	static final int DAYS = 7;

	private final AdminDashboardMapper mapper;
	private final Clock clock;

	@Autowired
	public AdminDashboardService(AdminDashboardMapper mapper) {
		this(mapper, Clock.system(SEOUL));
	}

	AdminDashboardService(AdminDashboardMapper mapper, Clock clock) {
		this.mapper = mapper;
		this.clock = clock;
	}

	public Dashboard dashboard() {
		LocalDate today = LocalDate.now(clock);
		LocalDateTime from = today.atStartOfDay();
		LocalDateTime to = today.plusDays(1).atStartOfDay();

		long calls = mapper.countCalls(from, to);
		long errors = mapper.countErrors(from, to);
		Double avg = mapper.avgLatency(from, to);
		AiToday ai = new AiToday(calls, mapper.sumTokens(from, to), errors, errorRate(errors, calls),
				avg == null ? null : Math.round(avg));

		return new Dashboard(today, mapper.countActiveUsers(), mapper.countUsersCreated(from, to),
				mapper.countJobOwners(from, to), ai, lastDays(today), mapper.countTodo());
	}

	/** 호출 수 0 이면 오류율은 0(0 나눗셈 방지). 소수 넷째 자리까지 반올림한 0~1 비율이다. */
	static double errorRate(long errors, long calls) {
		return calls == 0 ? 0.0 : Math.round((double) errors / calls * 10000) / 10000.0;
	}

	/** 오늘 포함 최근 7일을 오래된 날부터. 호출이 없는 날은 0. */
	private List<DailyCalls> lastDays(LocalDate today) {
		LocalDate first = today.minusDays(DAYS - 1);
		Map<LocalDate, Long> byDay = new HashMap<>();
		for (DailyCalls row : mapper.dailyCalls(first.atStartOfDay(), today.plusDays(1).atStartOfDay())) {
			byDay.put(row.date(), row.calls());
		}
		List<DailyCalls> result = new ArrayList<>();
		for (int i = 0; i < DAYS; i++) {
			LocalDate d = first.plusDays(i);
			result.add(new DailyCalls(d, byDay.getOrDefault(d, 0L)));
		}
		return result;
	}

}
