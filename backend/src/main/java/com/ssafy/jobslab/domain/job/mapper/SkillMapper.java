package com.ssafy.jobslab.domain.job.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.job.dto.SkillResponse;

/** 기술 사전 (ERD ② skill·skill_alias). 쿼리는 resources/mapper/job/SkillMapper.xml 에 있다. */
@Mapper
public interface SkillMapper {

	/** keyword 가 이름이나 별칭에 들어 있는 기술 (대소문자 무시). keyword 가 없으면 전부. 이름순. */
	List<SkillResponse> findSkills(@Param("keyword") String keyword, @Param("limit") int limit);

}
