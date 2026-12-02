package com.ssafy.jobslab.domain.job.controller;

import java.util.List;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.job.dto.SkillResponse;
import com.ssafy.jobslab.domain.job.mapper.SkillMapper;
import com.ssafy.jobslab.global.dto.PageResponse;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/** API 명세 2.4 기술 목록. 회원 전용(역량 목록과 같다). 기술은 공고 추출(JL05)이 만들고 검수에서 고친다. */
@Tag(name = "직무·역량")
@RestController
public class SkillController {

	/** 한 번에 주는 최대 개수. 화면은 키워드로 좁혀 고른다. */
	static final int LIMIT = 50;

	private final SkillMapper skillMapper;

	public SkillController(SkillMapper skillMapper) {
		this.skillMapper = skillMapper;
	}

	@Operation(summary = "기술 목록", description = "keyword 가 이름이나 별칭에 들어 있는 기술(대소문자 무시), 이름순 최대 50개.")
	@GetMapping("/api/skills")
	public PageResponse<SkillResponse> getSkills(@RequestParam(required = false) String keyword) {
		String k = keyword == null || keyword.isBlank() ? null : keyword.strip();
		List<SkillResponse> skills = skillMapper.findSkills(k, LIMIT);
		return PageResponse.single(skills);
	}

}
