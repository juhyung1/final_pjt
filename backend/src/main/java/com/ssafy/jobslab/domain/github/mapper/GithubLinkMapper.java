package com.ssafy.jobslab.domain.github.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkRow;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.GithubLinkWrite;
import com.ssafy.jobslab.domain.github.dto.GithubLinkDtos.MyGithubLink;

/**
 * 경험 기록의 GitHub 근거 링크 evidence_link (JL16a). 쿼리는 resources/mapper/github/GithubLinkMapper.xml 에 있다.
 * "lock" 으로 시작하는 메서드는 FOR UPDATE 잠금 읽기다. 잠그는 순서는 GithubLinkService 머리말을 따른다.
 * experience 를 읽기만 하고 바꾸지 않는다(revision 을 올리지 않으므로 분석이 오래됨(STALE)으로 바뀌지 않는다).
 */
@Mapper
public interface GithubLinkMapper {

	/** 내 경험 행을 잠그고 id 를 읽는다. 없거나 남의 것이면 빈 값. */
	Optional<Long> lockExperience(@Param("experienceId") long experienceId, @Param("userId") long userId);

	/** 내 경험이 있는지(잠그지 않는 읽기). */
	boolean experienceExists(@Param("experienceId") long experienceId, @Param("userId") long userId);

	/** 내 링크 행을 잠그고 id 를 읽는다. 없거나 남의 것이면 빈 값. */
	Optional<Long> lockLink(@Param("id") long id, @Param("userId") long userId);

	int countByExperience(@Param("experienceId") long experienceId);

	/** 같은 경험에 같은 주소가 이미 있는지. 대소문자를 구분하지 않는다(GitHub 는 owner·repo 대소문자를 구분하지 않는다). */
	boolean existsUrl(@Param("experienceId") long experienceId, @Param("url") String url);

	void insertLink(GithubLinkWrite link);

	/** 붙인 순서. */
	List<GithubLinkRow> findByExperience(@Param("experienceId") long experienceId);

	/** 내 모든 경험의 링크. 최근에 붙인 순. */
	List<MyGithubLink> findByUser(@Param("userId") long userId);

	int deleteLink(@Param("id") long id);

}
