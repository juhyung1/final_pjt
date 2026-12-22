package com.ssafy.jobslab.global.client.mail;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

/** 메일 보내는 방식 고르기: 설정이 없으면 준비 안 됨, 파일로 쓰기(로컬 확인용)는 localhost 에서만. */
class MailConfigTest {

	@TempDir Path directory;

	private static MailProperties properties(String username, String password, String outboxDir) {
		return new MailProperties(null, null, username, password, null, outboxDir, null, null, null, null, null);
	}

	@Test
	void 설정이_없으면_준비_안_됨이고_계정과_앱_비밀번호가_있어야_SMTP() {
		MailConfig config = new MailConfig();
		assertThat(config.accountMailer(properties("", "", ""), "").isReady()).isFalse();
		assertThat(config.accountMailer(properties("sender@example.com", "", ""), "").isReady()).isFalse();
		assertThat(config.accountMailer(properties("sender@example.com", "abcd efgh ijkl mnop", ""), ""))
				.isInstanceOf(SmtpAccountMailer.class);
	}

	@Test
	void 파일로_쓰기는_사이트_주소가_localhost_일_때만_켜진다() {
		MailConfig config = new MailConfig();
		MailProperties outbox = properties("", "", directory.toString());
		assertThat(config.accountMailer(outbox, "http://localhost:5173")).isInstanceOf(OutboxAccountMailer.class);
		assertThat(config.accountMailer(outbox, "http://127.0.0.1:5173")).isInstanceOf(OutboxAccountMailer.class);
		for (String url : new String[] { "", "https://fitroute.duckdns.org", "https://localhost.example.com",
				"http://10.0.0.5", "not a url" }) {
			assertThat(config.accountMailer(outbox, url).isReady()).as(url).isFalse();
		}
	}

	@Test
	void 파일_메일은_받는_사람과_본문을_남긴다() throws Exception {
		new OutboxAccountMailer(directory).send("to@example.com", "제목", "본문 123456");
		try (var files = Files.list(directory)) {
			Path file = files.findFirst().orElseThrow();
			assertThat(Files.readString(file, StandardCharsets.UTF_8)).contains("To: to@example.com", "Subject: 제목", "본문 123456");
		}
	}

	@Test
	void 운영_compose_는_파일로_쓰기_설정을_넘기지_않는다() throws Exception {
		assertThat(Files.readString(Path.of("../compose.production.yml"), StandardCharsets.UTF_8))
				.doesNotContain("MAIL_OUTBOX_DIR:").contains("MAIL_USERNAME:", "MAIL_PASSWORD:", "APP_BASE_URL:");
	}

	@Test
	void 설정_객체를_글로_바꿔도_계정과_비밀번호가_나오지_않는다() {
		assertThat(properties("sender@example.com", "secretsecret", "").toString())
				.doesNotContain("sender@example.com", "secretsecret");
	}
}
