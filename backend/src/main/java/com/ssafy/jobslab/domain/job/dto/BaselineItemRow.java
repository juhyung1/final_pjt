package com.ssafy.jobslab.domain.job.dto;

import java.time.LocalDate;

/** baseline_job_ability 한 행. */
public record BaselineItemRow(Long id, String occupationName, String unitName, String elementName,
		String baselineType, String source, LocalDate baseDate) {
}
