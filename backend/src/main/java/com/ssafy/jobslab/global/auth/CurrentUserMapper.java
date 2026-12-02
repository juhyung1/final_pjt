package com.ssafy.jobslab.global.auth;

import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

/** 로그인 아이디로 활성 users.id 를 찾는다. */
@Mapper
public interface CurrentUserMapper {

	@Select("SELECT id FROM users WHERE login_id = #{loginId} AND status = 'ACTIVE'")
	Optional<Long> findActiveUserId(@Param("loginId") String loginId);

}
