package com.ssafy.jobslab.global.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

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

}
