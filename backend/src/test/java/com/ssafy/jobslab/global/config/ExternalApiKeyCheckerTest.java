package com.ssafy.jobslab.global.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

class ExternalApiKeyCheckerTest {

	@Test
	void 비어있거나_공백인_키_이름만_순서대로_돌려준다() {
		Map<String, String> keys = new LinkedHashMap<>();
		keys.put("AI_API_KEY", "");
		keys.put("PUBLIC_DATA_SERVICE_KEY", "value");
		keys.put("CAREERNET_API_KEY", "   ");

		assertThat(ExternalApiKeyChecker.missingKeyNames(keys))
				.containsExactly("AI_API_KEY", "CAREERNET_API_KEY");
	}

	@Test
	void 모두_채워져_있으면_빈_목록() {
		assertThat(ExternalApiKeyChecker.missingKeyNames(Map.of("AI_API_KEY", "v"))).isEmpty();
	}

	@Test
	void GitHub_연결_키_세_개도_이름으로_확인하고_값은_로그에_남기지_않는다() {
		Logger logger = (Logger) LoggerFactory.getLogger(ExternalApiKeyChecker.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);
		try {
			new ExternalApiKeyChecker("ai", "public", "career", "", "  ", "http://localhost:5173/api/github/callback").warnMissingKeys();
		}
		finally {
			logger.detachAppender(appender);
		}

		assertThat(appender.list).hasSize(1);
		String message = appender.list.get(0).getFormattedMessage();
		assertThat(message).contains("GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET");
		assertThat(message).doesNotContain("GITHUB_REDIRECT_URI").doesNotContain("localhost");
	}

}
