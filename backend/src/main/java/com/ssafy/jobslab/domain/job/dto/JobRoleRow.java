package com.ssafy.jobslab.domain.job.dto;

/** job_role 한 행. */
public record JobRoleRow(Long id, String name, String baselineType, String description) {
}
