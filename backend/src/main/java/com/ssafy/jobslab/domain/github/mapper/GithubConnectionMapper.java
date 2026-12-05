package com.ssafy.jobslab.domain.github.mapper;

import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.AccountRow;
import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.AccountWrite;

/**
 * GitHub 계정 연결 oauth_account (JL16b). 쿼리는 resources/mapper/github/GithubConnectionMapper.xml 에 있다.
 * 잠그는 순서는 GithubConnectionService 머리말을 따른다(users 행 → oauth_account).
 */
@Mapper
public interface GithubConnectionMapper {

	/** 내 연결. 없으면 빈 값. */
	Optional<AccountRow> findByUser(@Param("userId") long userId);

	/** 이 GitHub 계정(숫자 id)을 쓰는 회원의 id. 아무도 안 쓰면 빈 값. */
	Optional<Long> findOwnerOfAccount(@Param("providerUserId") String providerUserId);

	void insertAccount(AccountWrite account);

	/** 내 연결을 지운다. 지운 행 수(연결이 없었으면 0). */
	int deleteByUser(@Param("userId") long userId);

}
