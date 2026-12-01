package com.ssafy.jobslab.domain.job.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 직무 상세(S-18). 하는 일(description), 핵심 역량, 예시 작업, 커리어넷 설명, 출처·기준일.
 * 커리어넷 정보는 아직 동기화 전이면 null 이다.
 */
public record JobRoleDetailResponse(Long id, String name, String baselineType, String description,
		List<CompetencyResponse> competencies, List<String> exampleTasks, CareerNet careerNet,
		List<Source> sources) {

	public record CareerNet(String jobName, String summary, LocalDateTime syncedAt) {
	}

	public record Source(String name, LocalDate baseDate) {
	}

}
