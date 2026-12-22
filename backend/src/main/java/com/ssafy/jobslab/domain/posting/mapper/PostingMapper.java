package com.ssafy.jobslab.domain.posting.mapper;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.posting.dto.PostingDtos.InterestRoleRow;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.PostingRow;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.RequirementRow;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.SearchCondition;

/** 등록 공고 검색·상세 (JL03). 쿼리는 resources/mapper/posting/PostingMapper.xml 에 있다. */
@Mapper
public interface PostingMapper {

	/** limit 이 null 이면 조건에 맞는 공고를 모두 준다 (추천순은 서버에서 정렬한다). */
	List<PostingRow> findPostings(@Param("c") SearchCondition condition, @Param("offset") int offset,
			@Param("limit") Integer limit);

	long countPostings(@Param("c") SearchCondition condition);

	Optional<PostingRow> findPosting(long id);

	String findBody(long id);

	/** 운영자가 만든 AI 3줄 요약(줄바꿈으로 이은 문자열). 없으면 null. */
	String findAiSummary(long id);

	/** 확정된 요구 역량만. 공고 id, 요구 id 순. */
	List<RequirementRow> findRequirements(@Param("postingIds") Collection<Long> postingIds);

	/** 내 경험 기록에 붙은 역량 id (중복 없음). */
	List<Long> findEvidencedCompetencyIds(long userId);

	List<InterestRoleRow> findInterestRoles(long userId);

	/** 이 회원이 관심 공고로 저장한 공고와 그 관심 공고 id. 목록의 scrapped·scrapId 에 쓴다. */
	List<ScrapIdRow> findScrapIds(long userId);

	record ScrapIdRow(long postingId, long scrapId) {
	}

	/** 이 회원이 이 공고를 저장한 관심 공고(scrap)의 id. 저장 안 했으면 null. 상세에서 바로 취소하려고 상세 응답에 싣는다. */
	Long findScrapId(@Param("userId") long userId, @Param("postingId") long postingId);

}
