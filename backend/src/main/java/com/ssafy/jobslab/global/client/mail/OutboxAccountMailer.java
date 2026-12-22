package com.ssafy.jobslab.global.client.mail;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/**
 * 로컬 확인용: 메일을 보내지 않고 폴더에 파일 하나씩 쓴다. 파일 이름은 시각 순서라 마지막 파일이 최신 메일이다.
 * 인증 번호와 재설정 링크가 그대로 남으므로 {@link MailConfig} 가 localhost 주소일 때만 만든다.
 */
class OutboxAccountMailer implements AccountMailer {

	private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss-SSS");

	private final Path directory;

	OutboxAccountMailer(Path directory) {
		this.directory = directory;
	}

	@Override
	public boolean isReady() {
		return true;
	}

	@Override
	public void send(String to, String subject, String text) {
		try {
			Files.createDirectories(directory);
			String name = LocalDateTime.now().format(STAMP) + "-" + UUID.randomUUID().toString().substring(0, 8) + ".txt";
			Files.writeString(directory.resolve(name), "To: " + to + "\nSubject: " + subject + "\n\n" + text + "\n",
					StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new MailDeliveryException(e);
		}
	}
}
