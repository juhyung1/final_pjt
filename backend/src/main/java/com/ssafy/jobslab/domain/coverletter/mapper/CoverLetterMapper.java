package com.ssafy.jobslab.domain.coverletter.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.AiRow;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.ListRow;
import com.ssafy.jobslab.domain.coverletter.dto.CoverLetterDtos.Row;

/** 내가 쓴 자소서. SQL 은 mapper/coverletter/CoverLetterMapper.xml 에 있다. */
@Mapper
public interface CoverLetterMapper {

	boolean postingExists(@Param("postingId") long postingId);

	Optional<Row> find(@Param("userId") long userId, @Param("postingId") long postingId);

	List<ListRow> findAll(@Param("userId") long userId);

	/** 저장한 글이 없는 공고마다 가장 최근에 성공한 AI 초안·첨삭 한 건. */
	List<AiRow> findAiOnly(@Param("userId") long userId);

	void insert(@Param("userId") long userId, @Param("postingId") long postingId, @Param("questions") String questions,
			@Param("excluded") String excluded, @Param("finished") boolean finished, @Param("version") long version,
			@Param("now") LocalDateTime now);

	void update(@Param("userId") long userId, @Param("postingId") long postingId, @Param("questions") String questions,
			@Param("excluded") String excluded, @Param("finished") boolean finished, @Param("now") LocalDateTime now);

	/** 없어도 0 을 돌려줄 뿐이다. */
	int delete(@Param("userId") long userId, @Param("postingId") long postingId);

}
