package com.ssafy.jobslab.domain.ai.mapper;

import java.util.List;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

/** 직무 비교(D4) 근거 컨텍스트용 조회. 쿼리는 resources/mapper/ai/JobCompareMapper.xml 에 있다. */
@Mapper
public interface JobCompareMapper {

	List<JobRoleRow> findJobRoles(@Param("ids") List<Long> ids);

	/** role_competency → competency → ncs_unit 로 직무에 연결된 능력단위. id 순. */
	List<NcsRow> findNcsUnits(@Param("jobRoleId") long jobRoleId, @Param("limit") int limit);

	List<BaselineRow> findBaselines(@Param("jobRoleId") long jobRoleId, @Param("limit") int limit);

	/**
	 * 승인(APPROVED·EDITED)된 공고 요구 문장 후보. 평가용(EVAL) 공고 제외, 기술 이름이 있는 줄만, 필수 우선·id 순.
	 * 같은 기술·공고당 개수 제한은 서비스가 이 순서대로 걸러 정한다.
	 */
	List<RequirementRow> findRequirements(@Param("jobRoleId") long jobRoleId, @Param("limit") int limit);

	/** 공고에 나온 회사 이름(중복 없이). 결과 문장에 회사 이름이 새어 들어가는지 검사하는 데 쓴다. */
	List<String> findCompanies();

	record JobRoleRow(long id, String name, String description) {
	}

	record NcsRow(long id, String unitName, String definition) {
	}

	record BaselineRow(long id, String unitName, String elementName) {
	}

	record RequirementRow(long id, long skillId, String skillName, long postingId, String requirementType,
			String quote) {
	}

}
