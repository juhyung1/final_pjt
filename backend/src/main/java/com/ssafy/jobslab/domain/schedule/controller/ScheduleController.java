package com.ssafy.jobslab.domain.schedule.controller;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleItem;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.ScheduleListResponse;
import com.ssafy.jobslab.domain.schedule.dto.ScheduleDtos.WriteRequest;
import com.ssafy.jobslab.domain.schedule.service.ScheduleService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL20 내 일정 (WD-05). 모두 회원 전용(SecurityConfig 의 /api/** authenticated)이고 변경 요청은 CSRF 가 필요하다.
 * 남의 일정은 없는 일정과 같은 404 로 존재를 숨긴다. 일정은 S-34 에만 보이고 분석 점수·AI 브리핑에는 쓰지 않는다.
 */
@Tag(name = "내 일정")
@RestController
public class ScheduleController {

	private final ScheduleService service;
	private final CurrentUser currentUser;

	public ScheduleController(ScheduleService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "날짜 범위의 내 일정", description = "from·to(yyyy-MM-dd, 둘 다 필수, 포함, 366일 이하, 2000~2100년)로 날짜 범위를 준다. "
			+ "날짜, 시각(미정이 먼저), id 순서. 범위가 틀리면 400 INVALID_DATE_RANGE.")
	@GetMapping("/api/schedules")
	public ScheduleListResponse list(Authentication auth, @RequestParam(required = false) String from,
			@RequestParam(required = false) String to) {
		return service.list(currentUser.requireId(auth), from, to);
	}

	@Operation(summary = "일정 만들기", description = "type(DEADLINE·INTERVIEW·ETC)·title(1~100자)·scheduleDate(yyyy-MM-dd) 필수, scheduleTime(HH:mm)·memo(500자)·postingId 선택. "
			+ "400 INVALID_SCHEDULE_TYPE·INVALID_SCHEDULE_DATE·INVALID_SCHEDULE_TIME·VALIDATION_FAILED, 없는 공고 404 POSTING_NOT_FOUND, 500건이면 409 SCHEDULE_LIMIT.")
	@PostMapping("/api/schedules")
	public ResponseEntity<ScheduleItem> create(Authentication auth, @Valid @RequestBody WriteRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.create(currentUser.requireId(auth), request));
	}

	@Operation(summary = "일정 바꾸기", description = "만들기와 같은 칸을 모두 보낸다(안 보낸 시각·메모·공고는 비운다). 남의 일정·없는 일정은 404 SCHEDULE_NOT_FOUND.")
	@PatchMapping("/api/schedules/{id:\\d+}")
	public ScheduleItem update(Authentication auth, @PathVariable long id, @Valid @RequestBody WriteRequest request) {
		return service.update(currentUser.requireId(auth), id, request);
	}

	@Operation(summary = "일정 지우기", description = "남의 일정·없는 일정·이미 지운 일정은 404 SCHEDULE_NOT_FOUND.")
	@DeleteMapping("/api/schedules/{id:\\d+}")
	public ResponseEntity<Void> delete(Authentication auth, @PathVariable long id) {
		service.delete(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

}
