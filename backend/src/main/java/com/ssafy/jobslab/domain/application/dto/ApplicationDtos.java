package com.ssafy.jobslab.domain.application.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import jakarta.validation.constraints.Size;

/**
 * JL19 지원 상태 요청·응답과 DB 행 (WD-04). 설계: docs/직무실험실_ERD_초안_v1.3.md ⑧
 * <p>
 * 지원 상태는 S-20 "내 공고 관리"와 S-21 "지원 현황"에 표시만 한다. 분석 점수·AI 브리핑·공유 화면은 application 테이블을 읽지 않는다
 * (ApplicationIsolationTest 가 지킨다). status 값 목록은 DB CHECK 가 없어서 서버가 검사한다.
 */
public final class ApplicationDtos {

	public static final String PLANNED = "PLANNED";
	/** 지원 상태 값. 이 다섯 가지만 받는다(대문자 그대로). */
	public static final List<String> STATUSES = List.of(PLANNED, "APPLIED", "INTERVIEW", "OFFER", "REJECTED");
	public static final int MEMO_MAX = 500;
	public static final int MAX_PAGE_SIZE = 50;

	private ApplicationDtos() {
	}

	/**
	 * 지원 상태 저장(PUT)은 통째로 바꾸는 요청이다. 안 보낸 memo·appliedAt 은 비운다.
	 * status 와 appliedAt 은 값 검사가 모자라면 400 INVALID_STATUS·INVALID_APPLIED_AT 이라 문자열로 받는다(읽을 수 없는 날짜가 BAD_REQUEST 로 뭉개지지 않게).
	 * memo 가 500자를 넘으면 400 VALIDATION_FAILED.
	 */
	public record PutRequest(String status, @Size(max = MEMO_MAX, message = "메모는 500자까지 적을 수 있어요.") String memo, String appliedAt) {
	}

	/**
	 * 지원 상태 한 건과 공고 요약. 제목·회사·마감일은 스크랩과 달리 저장 때의 복사본이 아니라 지금 공고 값이다.
	 * expired 는 expiresAt 이 서울 기준 오늘보다 이전이면 true (마감일이 없으면 false, 스크랩과 같은 규칙).
	 * appliedAt 은 날짜(yyyy-MM-dd)만 있다.
	 */
	public record ApplicationItem(long id, Long postingId, String title, String company, LocalDate expiresAt, boolean expired,
			String status, String memo, LocalDate appliedAt, LocalDateTime updatedAt,
			@JsonInclude(JsonInclude.Include.NON_NULL) Long livePostingId) {
	}

	/** 저장 결과. created 면 새로 만든 것(201), 아니면 바꾼 것(200). */
	public record Saved(boolean created, ApplicationItem application) {
	}

	// ---- DB 행. SELECT 칸 순서를 ApplicationMapper.xml 과 맞춘다 (결과는 record 생성자에 칸 순서대로 들어간다). ----

	public record ApplicationRow(long id, Long postingId, String title, String company, LocalDate expiresAt, String status,
			String memo, LocalDateTime appliedAt, LocalDateTime updatedAt, Long livePostingId) {
	}

	/** 실시간 공공기관 공고의 지원 상태를 처음 남길 때 함께 저장하는 사본. 화면이 보낸 값이 아니라 서버가 받아 둔 내용이다. */
	public record LiveCopy(String title, String company, LocalDate expiresAt, String snapshot) {
	}

}
