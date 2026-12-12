package com.ssafy.jobslab.global.controller;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 서버가 떠 있는지 확인하는 용도다. 인증 없이 호출할 수 있다. */
@RestController
@RequestMapping("/api")
public class HealthController {

	private final String commit;

	/** 배포된 빌드의 커밋. 이미지 빌드 때 APP_COMMIT 로 넣고, 없으면 unknown. */
	public HealthController(@Value("${app.commit:unknown}") String commit) {
		// CI 는 40자리 전체 해시를 넘긴다. 화면에는 7자리만 보인다.
		this.commit = commit.length() > 7 ? commit.substring(0, 7) : commit;
	}

	@GetMapping("/health")
	public Map<String, String> health() {
		// status 를 먼저 둔다. 헬스체크가 "status":"UP" 문자열을 찾을 수 있게 순서를 고정한다.
		Map<String, String> body = new LinkedHashMap<>();
		body.put("status", "UP");
		body.put("commit", commit);
		return body;
	}

}
