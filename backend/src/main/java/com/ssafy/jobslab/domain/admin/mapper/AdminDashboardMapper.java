package com.ssafy.jobslab.domain.admin.mapper;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.admin.dto.AdminDashboardDtos.DailyCalls;
import com.ssafy.jobslab.domain.admin.dto.AdminDashboardDtos.Todo;

/** 운영자 대시보드 집계. 쿼리는 resources/mapper/admin/AdminDashboardMapper.xml 에 있고 개수·합계·평균만 읽는다. */
@Mapper
public interface AdminDashboardMapper {

	/** 가입 상태(ACTIVE) 회원 수. */
	long countActiveUsers();

	/** from 이상 to 미만에 가입한 회원 수. */
	long countUsersCreated(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	/** from 이상 to 미만에 AI 작업을 만든 서로 다른 회원 수. */
	long countJobOwners(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	long countCalls(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	long sumTokens(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	/** validation_error 가 있는 호출 수. */
	long countErrors(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	/** latency_ms 평균. 값이 없으면 null. */
	Double avgLatency(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	/** 날짜별 호출 수(호출이 있는 날만). */
	List<DailyCalls> dailyCalls(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

	/** 운영자가 처리할 일의 건수. */
	Todo countTodo();

}
