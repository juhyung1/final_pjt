package com.ssafy.jobslab.domain.auth.email;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * 메일에 넣는 사이트 주소. 설정(APP_BASE_URL)에서만 온다: 요청의 Host 헤더로 만들면 보낸 사람이 바꾼 주소로
 * 링크가 나갈 수 있다.
 */
@Component
public class SiteLinks {

	private final String baseUrl;

	public SiteLinks(@Value("${app.base-url:}") String baseUrl) {
		String value = baseUrl == null ? "" : baseUrl.strip();
		while (value.endsWith("/")) {
			value = value.substring(0, value.length() - 1);
		}
		this.baseUrl = value.startsWith("https://") || value.startsWith("http://") ? value : "";
	}

	public boolean isConfigured() {
		return !baseUrl.isEmpty();
	}

	/** 토큰은 # 뒤에 둔다. 브라우저가 서버로 보내지 않는 부분이라 접속 기록에 남지 않는다. */
	String resetPassword(String token) {
		return baseUrl + "/reset-password#token=" + token;
	}

	String login() {
		return baseUrl + "/login";
	}
}
