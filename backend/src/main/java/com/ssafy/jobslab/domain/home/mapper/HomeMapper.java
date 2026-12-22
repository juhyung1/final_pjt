package com.ssafy.jobslab.domain.home.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.home.dto.HomeDtos.ExperienceWithoutCheckin;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.HomeExperiment;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.RecentExperience;
import com.ssafy.jobslab.domain.home.dto.HomeDtos.SavedPostingRow;

/** 홈 화면에 필요한 요약만 읽는다. 모든 쿼리가 로그인한 사용자 id 로 묶인다. */
@Mapper
public interface HomeMapper {

	List<RecentExperience> findRecentExperiences(@Param("userId") long userId, @Param("limit") int limit);

	/** 체크아웃이 하나도 없는 가장 최근 기록. */
	Optional<ExperienceWithoutCheckin> findLatestExperienceWithoutCheckin(@Param("userId") long userId);

	List<HomeExperiment> findExperimentsByStatus(@Param("userId") long userId, @Param("status") String status,
			@Param("limit") int limit);

	List<SavedPostingRow> findRecentScraps(@Param("userId") long userId, @Param("limit") int limit);

}
