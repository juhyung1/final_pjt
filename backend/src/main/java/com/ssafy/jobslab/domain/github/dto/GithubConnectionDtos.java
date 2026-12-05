package com.ssafy.jobslab.domain.github.dto;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * JL16b GitHub 계정 연결 응답과 DB 행 (WD-01). 설계: docs/ares-0410/decisions/2026-12-04-JL15-JL16-설계.md 3.4·3.6절
 * <p>
 * 응답에는 GitHub 숫자 id·토큰·회원 id 를 넣지 않는다(공개 로그인 이름만). 토큰은 어디에도 저장하지 않는다.
 */
public final class GithubConnectionDtos {

	/** GitHub 가 계정 정보를 돌려줄 때 쓰는 provider 값. oauth_account.provider 에 들어간다. */
	public static final String PROVIDER = "GITHUB";

	private GithubConnectionDtos() {
	}

	/**
	 * 연결 상태. 연결돼 있지 않으면 login·connectedAt 키는 없다. configured 는 서버에 OAuth 키가 있는지다(없으면 연결 버튼을 막는다).
	 * 키가 없어도 이미 있는 연결은 보이고 해제할 수 있어서 키 문제를 오류 응답이 아니라 값으로 알린다.
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	public record ConnectionStatus(boolean configured, boolean connected, String login, LocalDateTime connectedAt) {
	}

	/** 승인 화면 주소. 프론트는 이 주소로 이동하는 것 말고는 하지 않는다. */
	public record StartResponse(String authorizeUrl) {
	}

	// ---- DB 행. SELECT 칸 순서를 GithubConnectionMapper.xml 과 맞춘다 (결과는 record 생성자에 칸 순서대로 들어간다). ----

	public record AccountRow(String providerUserId, String providerLogin, LocalDateTime connectedAt) {
	}

	/** 새 연결 행. */
	public static final class AccountWrite {

		private Long id;
		private final long userId;
		private final String provider;
		private final String providerUserId;
		private final String providerLogin;
		private final LocalDateTime connectedAt;

		public AccountWrite(long userId, String providerUserId, String providerLogin, LocalDateTime connectedAt) {
			this.userId = userId;
			this.provider = PROVIDER;
			this.providerUserId = providerUserId;
			this.providerLogin = providerLogin;
			this.connectedAt = connectedAt;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getUserId() {
			return userId;
		}

		public String getProvider() {
			return provider;
		}

		public String getProviderUserId() {
			return providerUserId;
		}

		public String getProviderLogin() {
			return providerLogin;
		}

		public LocalDateTime getConnectedAt() {
			return connectedAt;
		}

	}

}
