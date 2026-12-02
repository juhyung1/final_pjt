package com.ssafy.jobslab.domain.auth.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.auth.dto.AdminUserDtos.UserItem;

/** A-04 회원 목록·역할 변경. 쿼리는 resources/mapper/auth/AdminUserMapper.xml 에 있다. 탈퇴 회원은 다루지 않는다. */
@Mapper
public interface AdminUserMapper {

	/** keyword 는 LIKE 와일드카드(%, _)와 이스케이프 문자(!) 앞에 ! 를 붙인 값이다. null 이면 전체. */
	List<UserItem> findUsers(@Param("keyword") String keyword, @Param("offset") int offset, @Param("limit") int limit);

	long countUsers(@Param("keyword") String keyword);

	Optional<UserItem> findUser(long id);

	/** 활성 회원 행을 잠그고 읽는다. 동시에 들어온 역할 변경이 서로 덮지 않게 한다. */
	Optional<UserItem> lockUser(long id);

	void updateRole(@Param("id") long id, @Param("role") String role);

}
