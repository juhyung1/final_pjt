package com.ssafy.jobslab.domain.analysis.dto;

import java.time.LocalDate;

import jakarta.validation.constraints.NotNull;

/** POST /api/analyses 본문. 기간은 양 끝을 포함하는 Asia/Seoul 날짜다. */
public record AnalysisCreateRequest(@NotNull LocalDate periodStart, @NotNull LocalDate periodEnd) {
}
