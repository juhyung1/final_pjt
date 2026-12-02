package com.ssafy.jobslab.domain.posting.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;

import com.ssafy.jobslab.domain.posting.dto.GapRows.EvidenceRow;
import com.ssafy.jobslab.domain.posting.dto.GapRows.RequirementRow;

/** 경험 공백 분석 (JL06). 쿼리는 resources/mapper/posting/PostingGapMapper.xml 에 있다. */
@Mapper
public interface PostingGapMapper {

	Optional<String> findJobRoleName(long jobRoleId);

	List<RequirementRow> findRequirements(long jobRoleId);

	List<EvidenceRow> findEvidence(long userId);

	int countExperiences(long userId);

}
