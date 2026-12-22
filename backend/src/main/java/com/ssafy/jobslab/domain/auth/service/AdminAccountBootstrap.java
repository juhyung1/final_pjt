package com.ssafy.jobslab.domain.auth.service;

import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/**
 * 로컬 운영자 계정. {@code ADMIN_LOGIN_ID}·{@code ADMIN_PASSWORD} 가 .env 에 모두 있으면 서버가 뜰 때 한 번 만든다.
 * 공개 저장소라 계정 값은 코드·시드에 두지 않는다. 같은 아이디가 이미 있으면 아무것도 바꾸지 않는다(일반 회원을 운영자로 올리지 않는다).
 * 값이 잘못돼도 서버는 계속 뜬다. 비밀번호는 로그에 남기지 않는다.
 */
@Component
public class AdminAccountBootstrap implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(AdminAccountBootstrap.class);

	private final JdbcTemplate db;
	private final PasswordEncoder encoder;
	private final String loginId;
	private final String password;

	public AdminAccountBootstrap(JdbcTemplate db, PasswordEncoder encoder,
			@Value("${app.admin.login-id:}") String loginId, @Value("${app.admin.password:}") String password) {
		this.db = db;
		this.encoder = encoder;
		this.loginId = loginId == null ? "" : loginId.trim();
		this.password = password == null ? "" : password;
	}

	@Override
	public void run(ApplicationArguments args) {
		if (loginId.isEmpty() || password.isEmpty()) return;
		int bytes = password.getBytes(StandardCharsets.UTF_8).length;
		if (loginId.length() > 100 || password.length() < 8 || bytes > 72) {
			log.warn("운영자 계정 값이 규칙에 맞지 않아 만들지 않습니다. 아이디 100자 이하, 비밀번호 8자 이상·72바이트 이하");
			return;
		}
		try {
			String role = db.query("SELECT role FROM users WHERE login_id = ?",
					rs -> rs.next() ? rs.getString(1) : null, loginId);
			if (role != null) {
				if (!"ADMIN".equals(role)) log.warn("운영자 아이디가 이미 일반 회원으로 있어 바꾸지 않습니다. ADMIN_LOGIN_ID 를 다른 값으로 바꾸세요.");
				return;
			}
			db.update("INSERT INTO users (login_id, password_hash, name, nickname, role, status) VALUES (?, ?, '운영자', '운영자', 'ADMIN', 'ACTIVE')",
					loginId, encoder.encode(password));
			log.info("로컬 운영자 계정을 만들었습니다.");
		} catch (RuntimeException e) {
			log.error("운영자 계정을 만들지 못했습니다. 서버는 계속 뜹니다.", e);
		}
	}

}
