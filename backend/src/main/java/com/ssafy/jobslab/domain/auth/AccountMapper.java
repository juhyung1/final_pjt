package com.ssafy.jobslab.domain.auth;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

@Mapper
public interface AccountMapper {
	@Select("SELECT id, login_id, nickname, role, password_hash, (status = 'ACTIVE') AS active FROM users WHERE login_id = #{loginId}")
	Account find(String loginId);

	/** 탈퇴하지 않은 다른 회원(excludeId 제외)이 같은 닉네임을 쓰는지. 앞뒤 공백·대소문자는 무시한다. */
	@Select("SELECT COUNT(*) > 0 FROM users WHERE status <> 'WITHDRAWN' AND id <> #{excludeId} "
			+ "AND LOWER(TRIM(nickname)) = LOWER(TRIM(#{nickname}))")
	boolean nicknameTaken(String nickname, long excludeId);

	/** 가입. 필수 약관 동의는 AccountService 가 확인한 뒤라 동의 시각을 지금으로 남긴다. */
	@Insert("INSERT INTO users (login_id, password_hash, name, nickname, role, status, terms_agreed_at, privacy_agreed_at) "
			+ "VALUES (#{loginId}, #{passwordHash}, #{name}, #{nickname}, 'USER', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")
	void insert(String loginId, String passwordHash, String name, String nickname);

	/** 온보딩(첫 둘러보기)을 봤는지. 본 시각이 있으면 true. */
	@Select("SELECT onboarding_seen_at IS NOT NULL FROM users WHERE id = #{id}")
	boolean onboardingSeen(long id);

	/** 본 시각을 처음 한 번만 남긴다(이미 있으면 그대로 둔다). 여러 번 불러도 같은 결과(멱등). */
	@Update("UPDATE users SET onboarding_seen_at = COALESCE(onboarding_seen_at, CURRENT_TIMESTAMP) WHERE id = #{id} AND status = 'ACTIVE'")
	int markOnboardingSeen(long id);

	record Account(long id, String loginId, String nickname, String role, String passwordHash, boolean active) {
		AuthController.UserResponse user() {
			return new AuthController.UserResponse(id, loginId, nickname, role);
		}
	}
}
