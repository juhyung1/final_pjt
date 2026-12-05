package com.ssafy.jobslab.global.config;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * 서버가 뜬 뒤 외부 API 키가 비어 있는지 확인하고, 빈 키의 이름만 WARN 으로 남긴다.
 * 키가 없어도 서버는 계속 뜬다. 프론트 개발이나 CI 빌드는 키 없이 돌아야 하기 때문이다.
 * 키 값은 로그에 남기지 않는다.
 */
@Component
public class ExternalApiKeyChecker {

	private static final Logger log = LoggerFactory.getLogger(ExternalApiKeyChecker.class);

	private final Map<String, String> keys = new LinkedHashMap<>();

	public ExternalApiKeyChecker(
			@Value("${app.ai.api-key:}") String aiApiKey,
			@Value("${app.public-data.service-key:}") String publicDataServiceKey,
			@Value("${app.careernet.api-key:}") String careernetApiKey,
			@Value("${app.github.client-id:}") String githubClientId,
			@Value("${app.github.client-secret:}") String githubClientSecret,
			@Value("${app.github.redirect-uri:}") String githubRedirectUri) {
		keys.put("AI_API_KEY", aiApiKey);
		keys.put("PUBLIC_DATA_SERVICE_KEY", publicDataServiceKey);
		keys.put("CAREERNET_API_KEY", careernetApiKey);
		// GitHub 계정 연결(JL16b). 비어도 서버는 뜨고 연결 버튼만 꺼진다.
		keys.put("GITHUB_CLIENT_ID", githubClientId);
		keys.put("GITHUB_CLIENT_SECRET", githubClientSecret);
		keys.put("GITHUB_REDIRECT_URI", githubRedirectUri);
	}

	@EventListener(ApplicationReadyEvent.class)
	public void warnMissingKeys() {
		List<String> missing = missingKeyNames(keys);
		if (!missing.isEmpty()) {
			log.warn("외부 API 키가 비어 있습니다: {}. 루트 .env.example 을 참고해 .env 를 채우세요. 해당 API 호출은 실패합니다.",
					String.join(", ", missing));
		}
	}

	static List<String> missingKeyNames(Map<String, String> keys) {
		return keys.entrySet().stream()
				.filter(e -> e.getValue() == null || e.getValue().isBlank())
				.map(Map.Entry::getKey)
				.toList();
	}

}
