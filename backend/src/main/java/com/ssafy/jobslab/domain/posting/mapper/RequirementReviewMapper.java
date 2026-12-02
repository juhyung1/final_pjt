package com.ssafy.jobslab.domain.posting.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.ReviewItem;
import com.ssafy.jobslab.domain.posting.dto.RequirementReviewDtos.StoredRow;

/** JL05 요구 역량 검수. 쿼리는 resources/mapper/posting/RequirementReviewMapper.xml 에 있다. */
@Mapper
public interface RequirementReviewMapper {

	List<ReviewItem> findItems(@Param("reviewStatus") String reviewStatus, @Param("postingId") Long postingId,
			@Param("offset") int offset, @Param("limit") int limit);

	long countItems(@Param("reviewStatus") String reviewStatus, @Param("postingId") Long postingId);

	Optional<ReviewItem> findItem(long id);

	Optional<StoredRow> findStored(long id);

	/** 기술의 역량 id. 없는 기술이면 비어 있다. */
	Optional<Long> findSkillCompetency(long skillId);

	boolean existsCompetency(long competencyId);

	void update(@Param("id") long id, @Param("competencyId") Long competencyId, @Param("skillId") Long skillId,
			@Param("requirementType") String requirementType, @Param("reviewStatus") String reviewStatus);

}
