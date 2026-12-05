package com.ssafy.jobslab.domain.github.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.AccountRow;
import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.ConnectionStatus;
import com.ssafy.jobslab.domain.github.dto.GithubConnectionDtos.StartResponse;
import com.ssafy.jobslab.domain.github.service.GithubConnectionService;
import com.ssafy.jobslab.domain.github.service.GithubOAuthService;
import com.ssafy.jobslab.domain.github.service.GithubOAuthService.CallbackResult;
import com.ssafy.jobslab.global.auth.CurrentUser;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;

/**
 * JL16b GitHub 계정 연결 (WD-01). 모두 회원 전용(SecurityConfig 의 /api/** authenticated)이고 POST·DELETE 는 CSRF 가 필요하다.
 * 콜백은 GET 이라 CSRF 대신 세션의 상태 값(state)이 막는다. 토큰은 저장하지 않고 공개 로그인 이름만 남긴다.
 */
@Tag(name = "GitHub 계정 연결")
@RestController
public class GithubConnectionController {

	private final GithubConnectionService connections;
	private final GithubOAuthService oauth;
	private final CurrentUser currentUser;

	public GithubConnectionController(GithubConnectionService connections, GithubOAuthService oauth, CurrentUser currentUser) {
		this.connections = connections;
		this.oauth = oauth;
		this.currentUser = currentUser;
	}

	@Operation(summary = "GitHub 연결 상태", description = "{configured, connected, login, connectedAt}. 연결이 없으면 login·connectedAt 키가 없다. "
			+ "configured=false 면 서버에 OAuth 키가 없어 연결을 시작할 수 없다(이미 있는 연결은 그대로 보이고 해제할 수 있다).")
	@GetMapping("/api/github/connection")
	public ConnectionStatus status(Authentication auth) {
		long userId = currentUser.requireId(auth);
		AccountRow row = connections.find(userId).orElse(null);
		return row == null ? new ConnectionStatus(oauth.isConfigured(), false, null, null)
				: new ConnectionStatus(oauth.isConfigured(), true, row.providerLogin(), row.connectedAt());
	}

	@Operation(summary = "GitHub 연결 시작", description = "상태 값(state)을 세션에 두고 승인 화면 주소를 돌려준다. 권한 범위(scope)는 비어 있다. "
			+ "키가 없으면 503 GITHUB_NOT_CONFIGURED, 이미 연결돼 있으면 409 GITHUB_ALREADY_CONNECTED.")
	@PostMapping("/api/github/connection/start")
	public ResponseEntity<StartResponse> start(Authentication auth, HttpServletRequest request) {
		long userId = currentUser.requireId(auth);
		HttpSession session = request.getSession();
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(new StartResponse(oauth.start(userId, session)));
	}

	@Operation(summary = "GitHub 승인 뒤 돌아오는 주소(콜백)", description = "GitHub 가 브라우저를 보내는 GET 이라 JSON 이 아니라 302 로 /github?result=connected|denied|error"
			+ "(&reason=STATE_MISMATCH|EXCHANGE_FAILED|ACCOUNT_IN_USE|ALREADY_CONNECTED) 로 보낸다. 상태 값이 세션과 같지 않으면 GitHub 를 부르지 않는다. 로그인하지 않았으면 401.")
	@GetMapping("/api/github/callback")
	public ResponseEntity<Void> callback(Authentication auth, HttpServletRequest request,
			@RequestParam(required = false) String code, @RequestParam(required = false) String state,
			@RequestParam(required = false) String error) {
		long userId = currentUser.requireId(auth);
		CallbackResult result = oauth.complete(userId, request.getSession(false), code, state, error);
		return ResponseEntity.status(HttpStatus.FOUND)
				.header(HttpHeaders.LOCATION, result.redirectPath())
				.cacheControl(CacheControl.noStore())
				.build();
	}

	@Operation(summary = "GitHub 연결 해제", description = "204. 연결이 없어도 204(여러 번 눌러도 같다). 붙여 둔 GitHub 링크는 남는다. 토큰을 저장하지 않으므로 GitHub 쪽 완전한 해제는 GitHub 설정의 승인된 앱에서 한다.")
	@DeleteMapping("/api/github/connection")
	public ResponseEntity<Void> disconnect(Authentication auth) {
		connections.disconnect(currentUser.requireId(auth));
		return ResponseEntity.noContent().build();
	}

}
