package com.ssafy.jobslab.global.client.mail;

import java.net.URI;
import java.net.URISyntaxException;
import java.nio.file.Path;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.task.SyncTaskExecutor;
import org.springframework.core.task.TaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
@EnableConfigurationProperties(MailProperties.class)
public class MailConfig {

	private static final Logger log = LoggerFactory.getLogger(MailConfig.class);

	/** 설정이 없어도 서버는 뜬다. 그때는 {@code isReady()} 가 false 라 메일이 필요한 요청만 "준비 중" 이 된다. */
	@Bean
	AccountMailer accountMailer(MailProperties properties, @Value("${app.base-url:}") String baseUrl) {
		if (!properties.outboxDir().isEmpty()) {
			// 운영 서버에서 켜지지 않게 두 번 막는다: compose.production.yml 은 MAIL_OUTBOX_DIR 을 넘기지 않고,
			// 넘어와도 사이트 주소가 localhost 가 아니면 쓰지 않는다.
			if (isLocalAddress(baseUrl)) {
				log.warn("메일을 보내지 않고 파일로 씁니다(로컬 확인용). 폴더: {}", properties.outboxDir());
				return new OutboxAccountMailer(Path.of(properties.outboxDir()));
			}
			log.warn("MAIL_OUTBOX_DIR 은 APP_BASE_URL 이 localhost 일 때만 씁니다. 무시합니다.");
		}
		if (properties.hasSmtp()) {
			return new SmtpAccountMailer(properties);
		}
		log.warn("메일 설정(MAIL_USERNAME·MAIL_PASSWORD)이 비어 있어 이메일 가입·비밀번호 찾기는 '준비 중' 으로 안내합니다.");
		return new AccountMailer() {
			@Override
			public boolean isReady() {
				return false;
			}

			@Override
			public void send(String to, String subject, String text) {
				throw new IllegalStateException("메일 설정이 없습니다.");
			}
		};
	}

	/** 비밀번호 찾기 메일 전용 스레드. 요청은 바로 끝내 가입 여부가 응답 시간에 드러나지 않게 한다. */
	@Bean
	TaskExecutor accountMailExecutor(MailProperties properties) {
		if (!properties.async()) {
			return new SyncTaskExecutor();
		}
		ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
		executor.setThreadNamePrefix("account-mail-");
		// 대기열이 가득 차야 max 까지 늘어나므로 동시에 보내는 수는 core 로 정한다.
		executor.setCorePoolSize(2);
		executor.setMaxPoolSize(2);
		executor.setAllowCoreThreadTimeOut(true);
		executor.setQueueCapacity(100);
		executor.initialize();
		return executor;
	}

	private static final Set<String> LOCAL_HOSTS = Set.of("localhost", "127.0.0.1", "[::1]");

	static boolean isLocalAddress(String url) {
		if (url == null || url.isBlank()) {
			return false;
		}
		try {
			String host = new URI(url.strip()).getHost();
			return host != null && LOCAL_HOSTS.contains(host);
		} catch (URISyntaxException e) {
			return false;
		}
	}
}
