package com.ssafy.jobslab.domain.analysis.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 두 분석의 비교 (JL10 축소판). roles 는 직무별 두 축·4분면의 전·후, newEvidence 는 후 분석에만 있는 근거다.
 * 근거는 직무마다 한 줄이라 같은 경험이 두 직무의 근거면 두 줄이 된다.
 */
public record CompareResponse(Snapshot before, Snapshot after, List<Role> roles, List<NewEvidence> newEvidence) {

	public record Snapshot(long id, String status, LocalDate periodStart, LocalDate periodEnd,
			LocalDateTime createdAt) {
	}

	/** 근거 부족인 축은 null(화면은 "미확인"). 4분면은 두 축이 모두 있을 때만 있다. */
	public record Role(long jobRoleId, String jobRoleName, Change<Double> experience, Change<Double> preference,
			Change<String> quadrant, Change<String> holdReason) {
	}

	public record Change<T>(T before, T after) {
	}

	/**
	 * sourceType EXPERIENCE·CHECKIN. experienceId 는 경험 화면(S-08) 링크용. experimentId 는 회고 근거용인데
	 * v1 공식이 회고를 쓰지 않아 지금은 늘 null 이다.
	 */
	public record NewEvidence(String sourceType, long sourceId, long jobRoleId, long experienceId, Long experimentId,
			String title, LocalDate date) {
	}

}
