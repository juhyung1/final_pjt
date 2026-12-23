package com.ssafy.jobslab.domain.auth.google;

import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Optional;
import java.util.function.LongSupplier;

import jakarta.servlet.http.HttpSession;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.util.WebUtils;

import com.ssafy.jobslab.domain.auth.AuthController;
import com.ssafy.jobslab.global.client.google.GoogleAccount;
import com.ssafy.jobslab.global.client.google.GoogleOAuthClient;
import com.ssafy.jobslab.global.client.google.GoogleOAuthException;
import com.ssafy.jobslab.global.client.google.GoogleOAuthProperties;

/**
 * 구글 로그인 흐름(12/21). 트랜잭션이 아니다: 구글을 부르는 동안 DB 잠금을 잡지 않는다(GithubOAuthService 와 같은 이유).
 * <ul>
 * <li>{@link #start}: state(256비트)·PKCE 검증값을 세션에 두고(10분, 한 번만 씀) 구글 승인 화면 주소를 돌려준다.</li>
 * <li>{@link #complete}: 콜백. state 확인 → 코드 교환·계정 읽기 → 로그인(연결된 회원) / 가입 대기(처음) / 재인증 표시(탈퇴 전).
 * 결과는 오류가 아니라 화면 이동 정보({@link Outcome})다.</li>
 * </ul>
 * 로그인 CSRF(남의 구글 계정으로 내 브라우저를 로그인시키는 공격)는 state 가 이 세션에서 시작한 것인지로 막는다.
 * 로그에는 실패 종류만 남기고 코드·토큰·이메일은 남기지 않는다.
 */
@Service
public class GoogleLoginService {

	private static final Logger log = LoggerFactory.getLogger(GoogleLoginService.class);

	static final String PENDING_KEY = "google.oauth.pending";
	static final String SIGNUP_KEY = "google.signup.pending";
	static final String REAUTH_KEY = "google.reauth";
	/** state·가입 대기 유효 시간(10분). */
	static final long TTL_MILLIS = 10L * 60 * 1000;
	/** 탈퇴 재인증 유효 시간(5분, 한 번만 쓴다). */
	static final long REAUTH_TTL_MILLIS = 5L * 60 * 1000;
	private static final int RANDOM_BYTES = 32;

	public enum Mode { LOGIN, REAUTH }

	/** 세션의 시작 정보. reauthUserId 는 재인증일 때 시작한 회원이다(콜백 때 같은 회원이어야 한다). */
	public record Pending(String state, String codeVerifier, Mode mode, Long reauthUserId, String redirect, long issuedAt)
			implements Serializable {
		@Override
		public String toString() {
			return "Pending[mode=" + mode + "]";
		}
	}

	/** 처음 들어온 구글 계정의 가입 대기. 가입 화면이 이메일을 보여 준다. */
	public record PendingSignup(String sub, String email, String redirect, long issuedAt) implements Serializable {
		@Override
		public String toString() {
			return "PendingSignup[]";
		}
	}

	/** 탈퇴 재인증 완료 표시. */
	public record Reauth(long userId, long at) implements Serializable {
	}

	/**
	 * 콜백 결과. path 는 서버가 고정 목록과 검사한 경로로만 만든 상대 경로다(요청 값을 그대로 되풀이하지 않는다).
	 * login 이 있으면 컨트롤러가 그 회원으로 로그인 세션을 만든 뒤 이동한다.
	 */
	public record Outcome(String path, AuthController.UserResponse login) {
		static Outcome to(String path) {
			return new Outcome(path, null);
		}
	}

	private final GoogleOAuthProperties properties;
	private final GoogleOAuthClient client;
	private final GoogleAccountMapper accounts;
	private final LongSupplier clock;
	private final SecureRandom random = new SecureRandom();

	@Autowired
	public GoogleLoginService(GoogleOAuthProperties properties, GoogleOAuthClient client, GoogleAccountMapper accounts) {
		this(properties, client, accounts, System::currentTimeMillis);
	}

	GoogleLoginService(GoogleOAuthProperties properties, GoogleOAuthClient client, GoogleAccountMapper accounts, LongSupplier clock) {
		this.properties = properties;
		this.client = client;
		this.accounts = accounts;
		this.clock = clock;
	}

	/**
	 * 시작. 키가 없으면 승인 화면 대신 안내 경로를 돌려준다. 재인증은 로그인한 회원만(userId 필요), 그 회원에 구글이 연결돼 있어야 한다.
	 * redirect 는 같은 사이트 경로만 받고 아니면 홈(/)으로 바꾼다.
	 */
	public String start(HttpSession session, Mode mode, Long userId, String redirect) {
		if (!properties.isConfigured()) {
			return mode == Mode.LOGIN ? "/login?oauth=error&reason=NOT_CONFIGURED" : "/settings?reauth=error&reason=NOT_CONFIGURED";
		}
		if (mode == Mode.REAUTH && (userId == null || accounts.findGoogleSub(userId).isEmpty())) {
			return "/settings?reauth=error&reason=NOT_LINKED";
		}
		String state = randomToken();
		String verifier = randomToken();
		synchronized (WebUtils.getSessionMutex(session)) {
			session.setAttribute(PENDING_KEY, new Pending(state, verifier, mode, mode == Mode.REAUTH ? userId : null,
					safeRedirect(redirect), clock.getAsLong()));
		}
		return client.authorizeUrl(state, challenge(verifier));
	}

	/**
	 * 콜백. state 가 없음·다름·만료·이미 씀이면 STATE_MISMATCH(구글을 부르지 않는다). 거절(error=access_denied)은 denied,
	 * 그 밖의 error·코드 없음·교환 실패는 EXCHANGE_FAILED. 재인증은 지금 로그인한 회원이 시작했고 같은 구글 계정이어야 한다(ACCOUNT_MISMATCH).
	 */
	public Outcome complete(HttpSession session, Long currentUserId, String code, String state, String error) {
		Optional<Pending> taken = takeMatching(session, state);
		if (taken.isEmpty()) {
			log.info("구글 로그인 콜백 거절: 상태 값이 맞지 않음");
			return Outcome.to("/login?oauth=error&reason=STATE_MISMATCH");
		}
		Pending pending = taken.get();
		boolean reauth = pending.mode() == Mode.REAUTH;
		String fail = reauth ? "/settings?reauth=error&reason=" : "/login?oauth=error&reason=";
		if (error != null && !error.isBlank()) {
			return Outcome.to("access_denied".equals(error) ? (reauth ? "/settings?reauth=denied" : "/login?oauth=denied") : fail + "EXCHANGE_FAILED");
		}
		if (code == null || code.isBlank() || !properties.isConfigured()) {
			return Outcome.to(fail + "EXCHANGE_FAILED");
		}
		GoogleAccount account;
		try {
			account = client.fetchAccount(code, pending.codeVerifier());
		} catch (GoogleOAuthException e) {
			log.warn("구글 로그인 실패: {}", e.getMessage());
			return Outcome.to(fail + "EXCHANGE_FAILED");
		}
		if (reauth) {
			return completeReauth(session, pending, currentUserId, account);
		}
		Optional<AuthController.UserResponse> user = accounts.findUserByGoogle(account.sub());
		if (user.isPresent()) {
			return new Outcome(pending.redirect(), user.get());
		}
		synchronized (WebUtils.getSessionMutex(session)) {
			session.setAttribute(SIGNUP_KEY, new PendingSignup(account.sub(), account.email(), pending.redirect(),
					clock.getAsLong()));
		}
		return Outcome.to("/signup/google");
	}

	private Outcome completeReauth(HttpSession session, Pending pending, Long currentUserId, GoogleAccount account) {
		if (currentUserId == null || !currentUserId.equals(pending.reauthUserId())) {
			return Outcome.to("/settings?reauth=error&reason=STATE_MISMATCH");
		}
		boolean same = accounts.findGoogleSub(currentUserId).map(account.sub()::equals).orElse(false);
		if (!same) {
			return Outcome.to("/settings?reauth=error&reason=ACCOUNT_MISMATCH");
		}
		synchronized (WebUtils.getSessionMutex(session)) {
			session.setAttribute(REAUTH_KEY, new Reauth(currentUserId, clock.getAsLong()));
		}
		return Outcome.to("/settings?reauth=google");
	}

	/** 가입 대기(10분 안). 없거나 지났으면 빈 값. 읽기만 하고 지우지 않는다(가입 화면을 새로 고쳐도 남게). */
	public Optional<PendingSignup> pendingSignup(HttpSession session) {
		if (session == null) {
			return Optional.empty();
		}
		Object stored = session.getAttribute(SIGNUP_KEY);
		if (stored instanceof PendingSignup p && clock.getAsLong() - p.issuedAt() <= TTL_MILLIS) {
			return Optional.of(p);
		}
		return Optional.empty();
	}

	public void clearPendingSignup(HttpSession session) {
		if (session != null) {
			session.removeAttribute(SIGNUP_KEY);
		}
	}

	/** 탈퇴 직전 재인증을 꺼내 쓴다(한 번만). 이 회원이 5분 안에 같은 구글 계정으로 확인했으면 true. */
	public boolean consumeReauth(HttpSession session, long userId) {
		if (session == null) {
			return false;
		}
		Object stored;
		synchronized (WebUtils.getSessionMutex(session)) {
			stored = session.getAttribute(REAUTH_KEY);
			session.removeAttribute(REAUTH_KEY);
		}
		return stored instanceof Reauth r && r.userId() == userId && clock.getAsLong() - r.at() <= REAUTH_TTL_MILLIS;
	}

	public boolean isConfigured() {
		return properties.isConfigured();
	}

	private Optional<Pending> takeMatching(HttpSession session, String received) {
		if (session == null || received == null) {
			return Optional.empty();
		}
		Object stored;
		synchronized (WebUtils.getSessionMutex(session)) {
			stored = session.getAttribute(PENDING_KEY);
			session.removeAttribute(PENDING_KEY);
		}
		if (!(stored instanceof Pending pending) || clock.getAsLong() - pending.issuedAt() > TTL_MILLIS) {
			return Optional.empty();
		}
		boolean equal = MessageDigest.isEqual(pending.state().getBytes(StandardCharsets.UTF_8), received.getBytes(StandardCharsets.UTF_8));
		return equal ? Optional.of(pending) : Optional.empty();
	}

	/** 같은 사이트 경로만 받는다: '/' 로 시작하고 '//'·'/\' 로 시작하지 않으며 제어 문자가 없다. 아니면 홈. */
	static String safeRedirect(String value) {
		if (value == null || value.isEmpty() || value.length() > 512 || !value.startsWith("/") || value.startsWith("//")
				|| value.startsWith("/\\") || value.chars().anyMatch(c -> c < 0x20 || c == 0x7f)) {
			return "/";
		}
		return value;
	}

	private String randomToken() {
		byte[] bytes = new byte[RANDOM_BYTES];
		random.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	/** 구글 회원의 이메일(GET /api/users/me 의 email, 본인에게만). 구글 회원이 아니면 빈 값. */
	public Optional<String> emailOf(long userId) {
		return accounts.findGoogleEmail(userId);
	}

	/** PKCE S256: base64url(SHA-256(verifier)). */
	static String challenge(String verifier) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256").digest(verifier.getBytes(StandardCharsets.US_ASCII));
			return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
