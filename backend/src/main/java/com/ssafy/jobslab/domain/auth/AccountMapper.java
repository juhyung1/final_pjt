package com.ssafy.jobslab.domain.auth;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;

@Mapper
public interface AccountMapper {
	@Select("SELECT id, login_id, nickname, role, password_hash, active FROM app_user WHERE login_id = #{loginId}")
	Account find(String loginId);

	@Insert("INSERT INTO app_user (login_id, password_hash, name, nickname, role, active) VALUES (#{loginId}, #{passwordHash}, #{name}, #{nickname}, 'USER', TRUE)")
	void insert(String loginId, String passwordHash, String name, String nickname);

	record Account(long id, String loginId, String nickname, String role, String passwordHash, boolean active) {
		AuthController.UserResponse user() {
			return new AuthController.UserResponse(id, loginId, nickname, role);
		}
	}
}
