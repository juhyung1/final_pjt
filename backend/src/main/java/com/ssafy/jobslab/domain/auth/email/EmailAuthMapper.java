package com.ssafy.jobslab.domain.auth.email;

import java.time.LocalDateTime;

import org.apache.ibatis.annotations.Delete;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Select;
import org.apache.ibatis.annotations.Update;

/** 메일 요청 기록·가입 인증 번호·비밀번호 재설정 링크. 번호와 링크는 해시만 저장한다. */
@Mapper
public interface EmailAuthMapper {

	// ── 메일 요청 기록(횟수 제한) ──
	@Delete("DELETE FROM mail_request WHERE created_at < #{before}")
	void deleteRequestsBefore(LocalDateTime before);

	@Select("SELECT COUNT(*) FROM mail_request WHERE purpose = #{purpose} AND email_hash = #{emailHash} AND created_at > #{after}")
	int countByEmail(String purpose, String emailHash, LocalDateTime after);

	/** 메일 요청만 센다. 닉네임 확인(NICKNAME)은 메일 한도를 깎지 않게 따로 센다. */
	@Select("SELECT COUNT(*) FROM mail_request WHERE client_hash = #{clientHash} AND created_at > #{after} AND purpose <> 'NICKNAME'")
	int countByClient(String clientHash, LocalDateTime after);

	@Select("SELECT COUNT(*) FROM mail_request WHERE client_hash = #{clientHash} AND created_at > #{after} AND purpose = #{purpose}")
	int countByClientPurpose(String purpose, String clientHash, LocalDateTime after);

	@Insert("INSERT INTO mail_request (purpose, email_hash, client_hash, created_at) "
			+ "VALUES (#{purpose}, #{emailHash}, #{clientHash}, #{now})")
	void insertRequest(String purpose, String emailHash, String clientHash, LocalDateTime now);

	// ── 가입 인증 번호(주소마다 최신 하나) ──
	@Delete("DELETE FROM signup_code WHERE email_hash = #{emailHash}")
	void deleteCode(String emailHash);

	@Delete("DELETE FROM signup_code WHERE expires_at < #{before}")
	void deleteCodesBefore(LocalDateTime before);

	@Insert("INSERT INTO signup_code (email_hash, code_hash, attempts, expires_at, created_at) "
			+ "VALUES (#{emailHash}, #{codeHash}, 0, #{expiresAt}, #{now})")
	void insertCode(String emailHash, String codeHash, LocalDateTime expiresAt, LocalDateTime now);

	@Select("SELECT id, code_hash, attempts, expires_at FROM signup_code WHERE email_hash = #{emailHash}")
	SignupCode findCode(String emailHash);

	/** 한 번의 시도를 먼저 센다. 0 이면 이미 다 썼거나 시간이 지났다. 동시에 보내도 max 번을 넘지 못한다. */
	@Update("UPDATE signup_code SET attempts = attempts + 1 WHERE id = #{id} AND attempts < #{max} AND expires_at > #{now}")
	int countAttempt(long id, int max, LocalDateTime now);

	/** 맞은 번호는 지워 한 번만 쓰게 한다. 1 을 받은 요청만 성공이다. */
	@Delete("DELETE FROM signup_code WHERE id = #{id}")
	int consumeCode(long id);

	// ── 비밀번호 재설정 링크 ──
	@Insert("INSERT INTO password_reset_token (user_id, token_hash, expires_at, created_at) "
			+ "VALUES (#{userId}, #{tokenHash}, #{expiresAt}, #{now})")
	void insertToken(long userId, String tokenHash, LocalDateTime expiresAt, LocalDateTime now);

	@Select("SELECT id, user_id, expires_at, used_at FROM password_reset_token WHERE token_hash = #{tokenHash}")
	ResetToken findToken(String tokenHash);

	/** 아직 안 쓰고 시간이 남은 링크를 쓴 것으로 바꾼다. 1 을 받은 요청만 비밀번호를 바꿀 수 있다. */
	@Update("UPDATE password_reset_token SET used_at = #{now} WHERE id = #{id} AND used_at IS NULL AND expires_at > #{now}")
	int consumeToken(long id, LocalDateTime now);

	@Update("UPDATE password_reset_token SET used_at = #{now} WHERE user_id = #{userId} AND used_at IS NULL")
	void invalidateTokens(long userId, LocalDateTime now);

	@Delete("DELETE FROM password_reset_token WHERE expires_at < #{before}")
	void deleteTokensBefore(LocalDateTime before);

	// ── 회원 ──
	/** 구글로 가입한 회원의 주소는 login_id 가 아니라 연결 행에 있다. 탈퇴하면 연결 행이 지워져 남지 않는다. */
	@Select("SELECT COUNT(*) FROM oauth_account WHERE provider = 'GOOGLE' AND LOWER(provider_login) = #{email}")
	int countGoogleEmail(String email);

	@Select("SELECT id, (status = 'ACTIVE') AS active, password_hash, (email_verified_at IS NOT NULL) AS verified "
			+ "FROM users WHERE LOWER(login_id) = #{email} ORDER BY id LIMIT 1")
	Owner findByEmail(String email);

	@Select("SELECT id, (status = 'ACTIVE') AS active, password_hash, (email_verified_at IS NOT NULL) AS verified "
			+ "FROM users WHERE id = #{id}")
	Owner findById(long id);

	@Select("SELECT id, (status = 'ACTIVE') AS active, password_hash, (email_verified_at IS NOT NULL) AS verified "
			+ "FROM users WHERE id = #{id} FOR UPDATE")
	Owner lockById(long id);

	/** 비밀번호를 바꾸고 버전을 올린다. 버전이 다른 로그인 세션은 다음 요청에서 끊긴다(SecurityConfig). */
	@Update("UPDATE users SET password_hash = #{passwordHash}, password_version = password_version + 1 WHERE id = #{id}")
	void updatePassword(long id, String passwordHash);

	@Select("SELECT password_version FROM users WHERE id = #{id}")
	int passwordVersion(long id);

	record SignupCode(long id, String codeHash, int attempts, LocalDateTime expiresAt) {
	}

	record ResetToken(long id, long userId, LocalDateTime expiresAt, LocalDateTime usedAt) {
	}

	record Owner(long id, boolean active, String passwordHash, boolean verified) {
		boolean hasPassword() {
			return passwordHash != null && !passwordHash.isEmpty();
		}

		/** 링크로 비밀번호를 다시 정할 수 있는 계정: 탈퇴하지 않았고, 이메일 인증으로 가입했고, 비밀번호가 있다. */
		boolean canReset() {
			return active && verified && hasPassword();
		}
	}
}
