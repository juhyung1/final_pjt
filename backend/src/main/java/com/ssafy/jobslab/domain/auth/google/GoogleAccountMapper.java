package com.ssafy.jobslab.domain.auth.google;

import java.util.Optional;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import com.ssafy.jobslab.domain.auth.AuthController;

/** 구글 로그인 연결(oauth_account provider='GOOGLE')과 구글 가입 회원 행. */
@Mapper
public interface GoogleAccountMapper {

	/** 구글 계정 번호(sub)로 연결된 회원. 탈퇴하면 연결 행이 지워지므로(WithdrawalService) 활성 회원만 나온다. */
	@Select("SELECT u.id, u.login_id, u.nickname, u.role FROM oauth_account o JOIN users u ON u.id = o.user_id "
			+ "WHERE o.provider = 'GOOGLE' AND o.provider_user_id = #{sub} AND u.status = 'ACTIVE'")
	Optional<AuthController.UserResponse> findUserByGoogle(String sub);

	/** 회원에 연결된 구글 계정 번호(탈퇴 재인증에서 같은 계정인지 본다). */
	@Select("SELECT provider_user_id FROM oauth_account WHERE user_id = #{userId} AND provider = 'GOOGLE'")
	Optional<String> findGoogleSub(long userId);

	/** 연결된 구글 이메일. 본인의 내 정보 화면에만 쓴다. 구글 회원이 아니면 빈 값. */
	@Select("SELECT provider_login FROM oauth_account WHERE user_id = #{userId} AND provider = 'GOOGLE'")
	Optional<String> findGoogleEmail(long userId);

	/** 구글로 가입한 회원의 주소는 login_id 가 아니라 연결 행에 있다. 탈퇴하면 연결 행이 지워져 남지 않는다. */
	@Select("SELECT COUNT(*) FROM oauth_account WHERE provider = 'GOOGLE' AND LOWER(provider_login) = #{email}")
	int countGoogleEmail(String email);

	/** 구글 가입 회원. 비밀번호는 빈 값(비밀번호 로그인 불가, AccountService.authenticate). 이름은 받지 않아 빈 값이다. 필수 약관 동의 시각을 남긴다. */
	@Insert("INSERT INTO users (login_id, password_hash, name, nickname, role, status, terms_agreed_at, privacy_agreed_at) "
			+ "VALUES (#{loginId}, '', '', #{nickname}, 'USER', 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)")
	void insertUser(@Param("loginId") String loginId, @Param("nickname") String nickname);

	@Select("SELECT id FROM users WHERE login_id = #{loginId}")
	long findUserId(String loginId);

	@Insert("INSERT INTO oauth_account (user_id, provider, provider_user_id, provider_login) VALUES (#{userId}, 'GOOGLE', #{sub}, #{login})")
	void insertLink(@Param("userId") long userId, @Param("sub") String sub, @Param("login") String login);

	@Select("SELECT id, login_id, nickname, role FROM users WHERE id = #{id}")
	AuthController.UserResponse findUser(long id);
}
