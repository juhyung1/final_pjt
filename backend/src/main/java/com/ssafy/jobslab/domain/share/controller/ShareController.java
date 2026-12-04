package com.ssafy.jobslab.domain.share.controller;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.share.dto.ShareDtos.CreatedShare;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.RenewRequest;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareListResponse;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRequest;
import com.ssafy.jobslab.domain.share.service.ShareService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL15 멘토 읽기 전용 공유 (WD-01) 중 회원이 만들고 관리하는 쪽. 모두 회원 전용(SecurityConfig 의 /api/** authenticated)이고
 * 변경 요청은 CSRF 가 필요하다. 멘토가 여는 공개 조회는 SharedViewController 다.
 * 응답의 token 은 만들 때(create)·다시 만들 때(renew)만 보인다. 목록에는 토큰도 분석 id 도 없다.
 */
@Tag(name = "멘토 공유")
@RestController
public class ShareController {

	private final ShareService service;
	private final CurrentUser currentUser;

	public ShareController(ShareService service, CurrentUser currentUser) {
		this.service = service;
		this.currentUser = currentUser;
	}

	@Operation(summary = "분석 결과 공유 링크 만들기", description = "내 분석 한 건의 직무 하나를 만료 시각이 있는 링크로 공유한다. expiresInDays 는 1·7·30(기본 7), 아니면 400 INVALID_EXPIRY. "
			+ "남의 분석 404 ANALYSIS_NOT_FOUND, 그 분석에 없는 직무 404 JOB_ROLE_NOT_FOUND, 근거가 지워진 분석 409 ANALYSIS_INVALIDATED, "
			+ "열려 있는 공유 5개 409 SHARE_LIMIT. token 은 이 응답에서만 보인다.")
	@PostMapping("/api/shares")
	public ResponseEntity<CreatedShare> create(Authentication auth, @Valid @RequestBody ShareRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED).body(service.create(currentUser.requireId(auth), request));
	}

	@Operation(summary = "내 공유 목록", description = "최근 만든 순, size 1~50(기본 20). status 는 OPEN·EXPIRED·REVOKED. 토큰과 분석 id 는 없다. "
			+ "openCount 는 쪽과 상관없이 열려 있는(회수·만료 아닌) 공유 전체 수이고 5개 한도 검사와 같은 조건이다.")
	@GetMapping("/api/shares")
	public ShareListResponse list(Authentication auth, @RequestParam(defaultValue = "0") int page,
			@RequestParam(defaultValue = "20") int size) {
		return service.list(currentUser.requireId(auth), page, size);
	}

	@Operation(summary = "공유 회수", description = "이미 회수·만료돼도 204. 남의 것·없는 것은 404 SHARE_NOT_FOUND. 회수한 링크는 바로 404 가 된다.")
	@DeleteMapping("/api/shares/{id}")
	public ResponseEntity<Void> revoke(Authentication auth, @PathVariable long id) {
		service.revoke(currentUser.requireId(auth), id);
		return ResponseEntity.noContent().build();
	}

	@Operation(summary = "링크 다시 만들기", description = "옛 링크를 회수하고 같은 설정으로 새 링크를 한 번에 만든다(한 트랜잭션). 본문은 선택이고 expiresInDays 는 1·7·30(기본 7). "
			+ "남의 것 404 SHARE_NOT_FOUND, 근거가 지워진 분석 409 ANALYSIS_INVALIDATED. 새 token 은 이 응답에서만 보인다.")
	@PostMapping("/api/shares/{id}/renew")
	public ResponseEntity<CreatedShare> renew(Authentication auth, @PathVariable long id,
			@RequestBody(required = false) RenewRequest request) {
		return ResponseEntity.status(HttpStatus.CREATED)
				.body(service.renew(currentUser.requireId(auth), id, request == null ? null : request.expiresInDays()));
	}

}
