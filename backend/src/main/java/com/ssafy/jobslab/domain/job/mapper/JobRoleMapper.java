package com.ssafy.jobslab.domain.job.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.job.dto.BaselineItemRow;
import com.ssafy.jobslab.domain.job.dto.CompetencyResponse;
import com.ssafy.jobslab.domain.job.dto.JobRoleDetailResponse;
import com.ssafy.jobslab.domain.job.dto.JobRoleRow;
import com.ssafy.jobslab.domain.job.dto.RoleCompetencyRow;

/** 직무·역량 사전(ERD ②) 조회. 쿼리는 resources/mapper/job/JobRoleMapper.xml 에 있다. */
@Mapper
public interface JobRoleMapper {

	List<JobRoleRow> findJobRoles(@Param("keyword") String keyword);

	Optional<JobRoleRow> findJobRole(@Param("id") long id);

	List<RoleCompetencyRow> findRoleCompetencyNames();

	List<CompetencyResponse> findCompetencies(@Param("jobRoleId") Long jobRoleId, @Param("keyword") String keyword);

	List<BaselineItemRow> findBaseline(@Param("jobRoleId") long jobRoleId);

	/** 내 경험에 태그된 역량의 NCS 능력단위 이름 (기준선 MY_RECORD 판정용). */
	List<String> findRecordedUnitNames(@Param("userId") long userId);

	Optional<JobRoleDetailResponse.CareerNet> findCareerNet(@Param("jobRoleId") long jobRoleId);

	int upsertCareerNet(@Param("jobRoleId") long jobRoleId, @Param("externalCode") String externalCode,
			@Param("jobName") String jobName, @Param("summary") String summary,
			@Param("syncedAt") LocalDateTime syncedAt);

}
