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
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ExtendRequest;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ExtendedShare;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.RenewRequest;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareListResponse;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareRequest;
import com.ssafy.jobslab.domain.share.dto.ShareDtos.ShareUrl;
import com.ssafy.jobslab.domain.share.service.ShareService;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL15 멘토 읽기 전용 공유 (WD-01) 중 회원이 만들고 관리하는 쪽. 모두 회원 전용(SecurityConfig 의 /api/** authenticated)이고
 * 변경 요청은 CSRF 가 필요하다. 멘토가 여는 공개 조회는 SharedViewController 다.
 * 응답의 token 은 만들 때(create)·다시 만들 때(renew)만 보인다. 목록에는 토큰도 분석 id 도 없고, 목록에서 복사하려면 /url 로 주소를 받는다(화면에는 보이지 않는다).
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

	@Operation(summary = "공유 기간 연장", description = "같은 링크의 만료를 늘린다. 본문 days 는 1·7·30 필수(아니면 400 INVALID_EXPIRY). 새 만료 = max(지금, 현재 만료) + days, 지금부터 최대 90일. "
			+ "만료된 링크는 같은 주소로 다시 열린다(열린 5개 한도 409 SHARE_LIMIT). 회수된 링크 409 SHARE_REVOKED, 이미 최대 409 EXTEND_LIMIT, 남의 것 404 SHARE_NOT_FOUND.")
	@PostMapping("/api/shares/{id}/extend")
	public ExtendedShare extend(Authentication auth, @PathVariable long id, @Valid @RequestBody ExtendRequest request) {
		return service.extend(currentUser.requireId(auth), id, request.days());
	}

	@Operation(summary = "공유 링크 복사용 주소", description = "열려 있는 내 링크의 sharePath(/shared/토큰)를 준다. 화면에 보이지 않고 클립보드로만 쓴다. "
			+ "남의 것·없는 것 404 SHARE_NOT_FOUND, 회수·만료 409 SHARE_NOT_OPEN, 복사할 수 없는 링크(예전 링크·키 없음) 409 SHARE_NOT_COPYABLE.")
	@GetMapping("/api/shares/{id}/url")
	public ResponseEntity<ShareUrl> url(Authentication auth, @PathVariable long id) {
		return ResponseEntity.ok().header("Cache-Control", "no-store").body(service.url(currentUser.requireId(auth), id));
	}

}
