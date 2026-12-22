package com.ssafy.jobslab.domain.share.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.share.dto.ShareDtos.SharedAnalysisResponse;
import com.ssafy.jobslab.domain.share.service.SharedViewService;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL15 멘토가 링크로 여는 공개 조회 (로그인 없음). GET 하나뿐이고 쓰기 경로는 없다.
 * 세션·쿠키·캐시 헤더는 SharedLinkSecurityConfig 의 전용 보안 체인이 정한다(세션 없음, CSRF 쿠키 없음,
 * Cache-Control: no-store, X-Robots-Tag: noindex). 이 메서드는 토큰을 어디에도 남기지 않는다.
 */
@Tag(name = "멘토 공유")
@RestController
public class SharedViewController {

	private final SharedViewService service;

	public SharedViewController(SharedViewService service) {
		this.service = service;
	}

	@Operation(summary = "공유 링크로 분석 결과 읽기 (공개)", description = "직무·기간·두 축 점수·4분면·보류 이유·근거 수만 보인다. 공유자가 켠 경우에만 근거 경험(experiences). AI 브리핑·체크아웃·id 는 없다. "
			+ "형식이 틀린 값·없는 링크·회수한 링크는 모두 404 SHARE_NOT_FOUND, 만료는 410 SHARE_EXPIRED, 근거가 지워진 분석은 410 SHARE_UNAVAILABLE.")
	@GetMapping("/api/shared/{token}")
	public SharedAnalysisResponse view(@PathVariable String token) {
		return service.view(token);
	}

}
