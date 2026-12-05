package com.ssafy.jobslab.domain.github.service;

import java.io.Serializable;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.function.LongSupplier;

import jakarta.servlet.http.HttpSession;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.util.WebUtils;

import com.ssafy.jobslab.domain.github.service.GithubConnectionService.SaveOutcome;
import com.ssafy.jobslab.global.client.github.GithubAccount;
import com.ssafy.jobslab.global.client.github.GithubOAuthClient;
import com.ssafy.jobslab.global.client.github.GithubOAuthException;
import com.ssafy.jobslab.global.client.github.GithubOAuthProperties;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * JL16b GitHub OAuth 연결 흐름의 앞뒤 (설계 3.4). 이 클래스는 트랜잭션이 아니다: GitHub 를 부르는 동안 DB 잠금을 잡지 않으려고
 * 상태 값 검사와 GitHub 호출을 여기서 끝내고, DB 쓰기만 {@link GithubConnectionService} 에 맡긴다.
 * <ul>
 * <li>{@link #start}: 무작위 상태 값(state)을 세션에 두고(10분, 한 번만 씀) 승인 화면 주소를 돌려준다.</li>
 * <li>{@link #complete}: GitHub 가 돌아온 콜백을 처리한다. 상태 값 확인 → 코드 교환·계정 읽기 → 저장 순서이고, 결과는 오류가 아니라
 * 화면 이동 주소({@link CallbackResult#redirectPath})로 돌려준다.</li>
 * </ul>
 * 상태 값이 틀리면 GitHub 를 부르지 않는다(남이 만든 콜백 주소로 내 계정에 다른 GitHub 계정을 붙이는 것을 막는다). 토큰은 저장하지 않고
 * GithubOAuthClient 안에서만 쓴다. 로그에는 실패 종류만 남기고 코드·토큰·비밀은 남기지 않는다.
 */
@Service
public class GithubOAuthService {

	private static final Logger log = LoggerFactory.getLogger(GithubOAuthService.class);

	/** 세션에 상태 값을 두는 이름. */
	public static final String SESSION_KEY = "github.oauth.pending";
	/** 상태 값 유효 시간(10분). */
	public static final long STATE_TTL_MILLIS = 10L * 60 * 1000;
	/** 상태 값 길이: 32바이트(256비트). 설계는 128비트 이상을 요구한다. */
	static final int STATE_BYTES = 32;
	static final String DENIED_ERROR = "access_denied";

	/**
	 * 세션에 두는 상태 값. 세션이 디스크에 저장돼도 되도록 Serializable 이다. 한 번 꺼내면 지워진다.
	 * 시작한 회원의 번호를 같이 둔다: 로그인은 세션 속성을 그대로 두므로(세션 번호만 바꾼다), 같은 세션에서 다른 회원으로 로그인하면
	 * 앞 회원이 시작한 상태 값이 남는다. 콜백이 그 값을 받아도 다른 회원에게는 연결되지 않아야 한다.
	 *
	 * @param userId 연결을 시작한 회원 번호
	 * @param issuedAtMillis 만든 시각(epoch 밀리초)
	 */
	public record PendingState(String state, long userId, long issuedAtMillis) implements Serializable {

		@Override
		public String toString() {
			return "PendingState[issuedAtMillis=" + issuedAtMillis + "]";
		}

	}

	/** 콜백 결과: 프론트로 보낼 result 와 reason. */
	public record CallbackResult(String result, String reason) {

		public static final CallbackResult CONNECTED = new CallbackResult("connected", null);
		public static final CallbackResult DENIED = new CallbackResult("denied", null);

		static CallbackResult error(String reason) {
			return new CallbackResult("error", reason);
		}

		/** 서버가 프론트로 보내는 상대 경로. 값은 모두 고정 목록에서 오고 요청 값을 되풀이하지 않는다. */
		public String redirectPath() {
			return "/github?result=" + result + (reason == null ? "" : "&reason=" + reason);
		}

	}

	private final GithubOAuthProperties properties;
	private final GithubOAuthClient client;
	private final GithubConnectionService connections;
	private final LongSupplier clock;
	private final SecureRandom random = new SecureRandom();

	@Autowired
	public GithubOAuthService(GithubOAuthProperties properties, GithubOAuthClient client, GithubConnectionService connections) {
		this(properties, client, connections, System::currentTimeMillis);
	}

	GithubOAuthService(GithubOAuthProperties properties, GithubOAuthClient client, GithubConnectionService connections, LongSupplier clock) {
		this.properties = properties;
		this.client = client;
		this.connections = connections;
		this.clock = clock;
	}

	/** 키가 채워져 있는지(화면의 연결 버튼을 켜고 끈다). */
	public boolean isConfigured() {
		return properties.isConfigured();
	}

	/**
	 * 연결을 시작한다. 키가 비어 있으면 503 GITHUB_NOT_CONFIGURED, 이미 연결돼 있으면 409 GITHUB_ALREADY_CONNECTED.
	 * 새 상태 값을 세션에 두고(앞에 있던 것은 덮어쓴다) 승인 화면 주소를 돌려준다.
	 */
	public String start(long userId, HttpSession session) {
		if (!properties.isConfigured()) {
			throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "GITHUB_NOT_CONFIGURED", "GitHub 연결은 아직 준비 중이에요. 링크는 직접 붙일 수 있어요.");
		}
		if (connections.find(userId).isPresent()) {
			throw new ApiException(HttpStatus.CONFLICT, "GITHUB_ALREADY_CONNECTED", "이미 GitHub 계정이 연결돼 있어요. 다른 계정으로 바꾸려면 먼저 연결을 해제해 주세요.");
		}
		byte[] bytes = new byte[STATE_BYTES];
		random.nextBytes(bytes);
		String state = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		synchronized (WebUtils.getSessionMutex(session)) {
			session.setAttribute(SESSION_KEY, new PendingState(state, userId, clock.getAsLong()));
		}
		return client.authorizeUrl(state);
	}

	/**
	 * GitHub 콜백을 처리한다. session 이 없거나 상태 값이 없음·다름·만료·이미 씀·다른 회원이 시작한 것이면 STATE_MISMATCH 다(이유를 나누어 알리지 않는다).
	 * 상태 값은 맞든 틀리든 이 호출에서 세션에서 지운다(한 번만 쓴다). 회원이 거절하면(error=access_denied) denied,
	 * 다른 error·코드 없음·교환 실패·계정 정보 이상은 EXCHANGE_FAILED, 다른 회원이 쓰는 계정은 ACCOUNT_IN_USE,
	 * 나는 이미 다른 계정에 연결돼 있으면 ALREADY_CONNECTED 다. 탈퇴한 회원은 401(ApiException)이다.
	 */
	public CallbackResult complete(long userId, HttpSession session, String code, String state, String error) {
		if (!takeMatchingState(session, userId, state)) {
			log.info("GitHub 연결 콜백 거절: 상태 값이 맞지 않음");
			return CallbackResult.error("STATE_MISMATCH");
		}
		if (error != null && !error.isBlank()) {
			return DENIED_ERROR.equals(error) ? CallbackResult.DENIED : CallbackResult.error("EXCHANGE_FAILED");
		}
		if (code == null || code.isBlank() || !properties.isConfigured()) {
			return CallbackResult.error("EXCHANGE_FAILED");
		}
		GithubAccount account;
		try {
			account = client.fetchAccount(code);
		} catch (GithubOAuthException e) {
			log.warn("GitHub 연결 실패: {}", e.getMessage());
			return CallbackResult.error("EXCHANGE_FAILED");
		}
		SaveOutcome outcome = connections.connect(userId, account);
		return switch (outcome) {
			case CONNECTED -> CallbackResult.CONNECTED;
			case ACCOUNT_IN_USE -> CallbackResult.error("ACCOUNT_IN_USE");
			case ALREADY_CONNECTED -> CallbackResult.error("ALREADY_CONNECTED");
		};
	}

	/**
	 * 세션의 상태 값을 꺼내 지우고, 받은 값과 같고 만료 전이며 지금 로그인한 회원이 시작한 것이면 true.
	 * 꺼내기와 지우기는 세션 단위로 한 번에 일어난다(재사용 방지). 다른 회원의 것이어도 지워진다.
	 */
	private boolean takeMatchingState(HttpSession session, long userId, String received) {
		if (session == null) {
			return false;
		}
		Object stored;
		synchronized (WebUtils.getSessionMutex(session)) {
			stored = session.getAttribute(SESSION_KEY);
			session.removeAttribute(SESSION_KEY);
		}
		if (!(stored instanceof PendingState pending) || received == null) {
			return false;
		}
		if (pending.userId() != userId) {
			return false;
		}
		if (clock.getAsLong() - pending.issuedAtMillis() > STATE_TTL_MILLIS) {
			return false;
		}
		return MessageDigest.isEqual(pending.state().getBytes(StandardCharsets.UTF_8), received.getBytes(StandardCharsets.UTF_8));
	}

}
