package com.ssafy.jobslab.domain.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;
import com.ssafy.jobslab.domain.auth.service.AdminAccountBootstrap;

/** 로컬 운영자 계정 만들기. 값이 있으면 한 번만 만들고, 이미 있는 아이디는 바꾸지 않는다. */
@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AdminAccountBootstrapTest {

	@Autowired JdbcTemplate db;
	@Autowired PasswordEncoder encoder;

	static final String PW = "local-admin-pw1";

	AdminAccountBootstrap boot(String id, String pw) {
		return new AdminAccountBootstrap(db, encoder, id, pw);
	}

	void run(AdminAccountBootstrap b) {
		b.run(new DefaultApplicationArguments());
	}

	int count(String id) {
		return db.queryForObject("SELECT COUNT(*) FROM users WHERE login_id=?", Integer.class, id);
	}

	@Test
	void 값이_있으면_운영자로_한_번만_만든다() {
		run(boot("boot-admin", PW));
		run(boot("boot-admin", PW));
		assertThat(count("boot-admin")).isEqualTo(1);
		var row = db.queryForMap("SELECT role, status, password_hash FROM users WHERE login_id='boot-admin'");
		assertThat(row.get("role")).isEqualTo("ADMIN");
		assertThat(row.get("status")).isEqualTo("ACTIVE");
		assertThat(encoder.matches(PW, (String) row.get("password_hash"))).isTrue();
	}

	@Test
	void 값이_비었거나_규칙에_안_맞으면_만들지_않는다() {
		run(boot("", PW));
		run(boot("boot-empty", ""));
		run(boot("boot-short", "short"));
		assertThat(count("boot-empty")).isZero();
		assertThat(count("boot-short")).isZero();
	}

	@Test
	void 같은_아이디의_일반_회원은_운영자로_올리지_않는다() {
		db.update("INSERT INTO users (login_id, password_hash, name, nickname, role) VALUES ('boot-user','x','회원','회원','USER')");
		run(boot("boot-user", PW));
		assertThat(db.queryForObject("SELECT role FROM users WHERE login_id='boot-user'", String.class)).isEqualTo("USER");
		assertThat(db.queryForObject("SELECT password_hash FROM users WHERE login_id='boot-user'", String.class)).isEqualTo("x");
	}

}
