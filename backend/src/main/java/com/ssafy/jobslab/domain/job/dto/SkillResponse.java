package com.ssafy.jobslab.domain.job.dto;

/** 기술 한 개 (기술 필터·검수 화면에서 고르기). SELECT 칸 순서와 맞춘다. */
public record SkillResponse(long id, String name, long competencyId, String competencyName) {
}
