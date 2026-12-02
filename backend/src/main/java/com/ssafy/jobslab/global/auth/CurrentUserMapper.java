package com.ssafy.jobslab.global.auth;

import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** 로그인 아이디로 users.id 를 찾는다. 로그인 API(PR #15)가 들어오면 principal 의 id 를 바로 쓰고 지운다. */
@Mapper
public interface CurrentUserMapper {

	@Select("SELECT id FROM users WHERE login_id = #{loginId} AND status = 'ACTIVE'")
	Optional<Long> findActiveUserId(@Param("loginId") String loginId);

}
