package com.ssafy.jobslab.domain.share.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import com.fasterxml.jackson.annotation.JsonInclude;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

/**
 * JL15 멘토 읽기 전용 공유 요청·응답과 DB 행 (WD-01). 설계: docs/ares-0410/decisions/2026-12-04-JL15-JL16-설계.md 2절
 * <p>
 * 값 검사는 DB CHECK 가 아니라 여기와 서비스가 한다(만료 일수 1·7·30, 열린 공유 5개).
 * 공개 응답(SharedAnalysisResponse)은 허용 목록 DTO 라서 설계 2.4·2.7 의 금지 항목(AI 브리핑 문장, 분석 id·공유 id·회원 id,
 * 체크아웃, 결과물 링크, 실명·로그인 아이디)을 담을 칸이 아예 없다. 새 칸을 더할 때는 설계 2.7 의 표를 먼저 본다.
 */
public final class ShareDtos {

	/** 만료 일수로 고를 수 있는 값과 기본값 (설계 결정 3번). 만들 때 최대 30일이고, 연장(extend)은 지금부터 최대 90일까지다. */
	public static final Set<Integer> EXPIRY_DAYS = Set.of(1, 7, 30);
	public static final int DEFAULT_EXPIRY_DAYS = 7;
	/** 사용자 한 명이 동시에 열어 둘 수 있는 공유 수 (설계 2.6). 넘으면 409 SHARE_LIMIT. */
	public static final int MAX_OPEN_SHARES = 5;
	/** 연장해도 만료가 지금(서울 시각)부터 이 일수를 넘지 못한다 (WT-07, 확인 필요). */
	public static final int MAX_EXTEND_FROM_NOW_DAYS = 90;
	/** 화면에 보이는 가린 링크의 가린 부분. 토큰 끝 4글자만 뒤에 붙는다. */
	public static final String MASK = "••••••••";
	public static final int MAX_PAGE_SIZE = 50;
	public static final String ANONYMOUS_NAME = "익명의 탐색자";
	/** 프론트 공유 결과 화면(S-32)의 경로. 링크 전체는 화면이 현재 주소 + 이 경로로 만든다. */
	public static final String SHARE_PATH_PREFIX = "/shared/";

	public static final String STATUS_OPEN = "OPEN";
	public static final String STATUS_EXPIRED = "EXPIRED";
	public static final String STATUS_REVOKED = "REVOKED";

	private ShareDtos() {
	}

	/** 공유 만들기. 불리언은 비우면 false, expiresInDays 는 비우면 7. 만료 일수 값 검사는 서비스가 한다(INVALID_EXPIRY). */
	public record ShareRequest(@NotNull(message = "분석을 골라 주세요.") @Positive Long analysisId,
			@NotNull(message = "직무를 골라 주세요.") @Positive Long jobRoleId, Boolean includeExperiences, Boolean showNickname,
			Integer expiresInDays) {
	}

	/** 연장. days 는 1·7·30 (값 검사는 서비스가 한다, INVALID_EXPIRY). */
	public record ExtendRequest(@NotNull(message = "연장할 기간을 골라 주세요.") Integer days) {
	}

	/** 연장 응답: 같은 링크의 새 만료 시각과 그때의 상태(OPEN). */
	public record ExtendedShare(long id, String status, LocalDateTime expiresAt) {
	}

	/** 복사용 주소 응답. 화면에 보이지 않고 클립보드로만 간다. 전체 주소는 화면이 현재 origin + sharePath 로 만든다. */
	public record ShareUrl(long id, String sharePath) {

		@Override
		public String toString() {
			return "ShareUrl[id=" + id + ", sharePath=***]";
		}

	}

	/** 다시 만들기. 본문 전체가 선택이다. */
	public record RenewRequest(Integer expiresInDays) {
	}

	/**
	 * 만들기·다시 만들기 응답. token 은 이 응답에서만 보이고 서버에는 해시만 남는다.
	 * 실수로 로그에 찍혀도 원문이 남지 않도록 toString 에서는 가린다.
	 */
	public record CreatedShare(long id, String token, String sharePath, LocalDateTime expiresAt) {

		@Override
		public String toString() {
			return "CreatedShare[id=" + id + ", token=***, expiresAt=" + expiresAt + "]";
		}

	}

	public record ShareJobRole(long id, String name) {
	}

	/**
	 * 내 공유 목록 응답. 일반 목록 형식 {content, page, size, totalElements} 에 openCount 를 더한다.
	 * openCount 는 어느 쪽을 요청했든 사용자의 전체 기준이고, 5개 한도 검사(countOpen)와 같은 조건(회수 안 됨·만료 안 됨)으로 센다.
	 * 목록은 만든 순 쪽이라 기록이 50건을 넘으면 열려 있는 링크가 첫 쪽 밖에 있을 수 있어서, 화면은 쪽 내용을 세지 않고 이 값을 쓴다.
	 */
	public record ShareListResponse(List<ShareItem> content, int page, int size, long totalElements, int openCount) {
	}

	/**
	 * 내 공유 목록 한 줄. 토큰·분석 id 는 없다. status 는 OPEN · EXPIRED · REVOKED.
	 * copyable 은 암호화해 둔 토큰이 있고 풀리는 링크(복사 가능), maskedLink 는 "/shared/••••••••끝4글자"(복사 불가면 null).
	 */
	public record ShareItem(long id, ShareJobRole jobRole, String status, LocalDateTime expiresAt, LocalDateTime createdAt,
			LocalDateTime lastViewedAt, int viewCount, boolean includeExperiences, boolean showNickname, boolean copyable,
			String maskedLink) {
	}

	public record SharedCompetency(String name, int level) {
	}

	/** 근거 경험 한 건. 작업 내용·날짜·종류·역량 태그만 있다(체크아웃·결과물 링크·경험 id 없음). */
	public record SharedExperience(LocalDate doneDate, String type, String task, List<SharedCompetency> competencies) {
	}

	/**
	 * 멘토가 보는 공개 응답 (허용 목록). experiences 는 공유자가 켠 경우에만 오고, 아니면 빈 배열이 아니라 키 자체가 없다.
	 * status 는 CURRENT 또는 STALE 이다(INVALIDATED 면 응답 대신 410 SHARE_UNAVAILABLE).
	 */
	public record SharedAnalysisResponse(String jobRoleName, LocalDate periodStart, LocalDate periodEnd, String status,
			Double experienceScore, Double preferenceScore, String quadrant, String holdReason, int evidenceCount,
			String sharedBy, LocalDateTime expiresAt, @JsonInclude(JsonInclude.Include.NON_NULL) List<SharedExperience> experiences) {
	}

	// ---- DB 행. SELECT 칸 순서를 ShareMapper.xml 과 맞춘다 (결과는 record 생성자에 칸 순서대로 들어간다). ----

	/** 새 공유 행. tokenHash 는 SHA-256 16진수 64자. */
	public static final class ShareWrite {

		private Long id;
		private final long ownerId;
		private final long snapshotId;
		private final long jobRoleId;
		private final boolean includeExperiences;
		private final boolean showNickname;
		private final String tokenHash;
		private final String tokenEnc;
		private final LocalDateTime expiresAt;
		private final LocalDateTime createdAt;

		public ShareWrite(long ownerId, long snapshotId, long jobRoleId, boolean includeExperiences, boolean showNickname,
				String tokenHash, String tokenEnc, LocalDateTime expiresAt, LocalDateTime createdAt) {
			this.ownerId = ownerId;
			this.snapshotId = snapshotId;
			this.jobRoleId = jobRoleId;
			this.includeExperiences = includeExperiences;
			this.showNickname = showNickname;
			this.tokenHash = tokenHash;
			this.tokenEnc = tokenEnc;
			this.expiresAt = expiresAt;
			this.createdAt = createdAt;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getOwnerId() {
			return ownerId;
		}

		public long getSnapshotId() {
			return snapshotId;
		}

		public long getJobRoleId() {
			return jobRoleId;
		}

		public boolean isIncludeExperiences() {
			return includeExperiences;
		}

		public boolean isShowNickname() {
			return showNickname;
		}

		public String getTokenHash() {
			return tokenHash;
		}

		/** 암호화한 토큰(없으면 null). 원문이 아니다. */
		public String getTokenEnc() {
			return tokenEnc;
		}

		public LocalDateTime getExpiresAt() {
			return expiresAt;
		}

		public LocalDateTime getCreatedAt() {
			return createdAt;
		}

		/** 해시도 로그에 남기지 않는다. */
		@Override
		public String toString() {
			return "ShareWrite[ownerId=" + ownerId + ", snapshotId=" + snapshotId + ", jobRoleId=" + jobRoleId + "]";
		}

	}

	/** 잠근 내 공유 행. 다시 만들 때 같은 설정을 쓰려고 읽는다. */
	public record ShareLock(long id, long snapshotId, long jobRoleId, boolean includeExperiences, boolean showNickname) {
	}

	/** 토큰 해시로 찾은 행. 공개 조회가 이것으로 회수·만료·소유자를 판단한다. */
	public record PublicShareRow(long id, long ownerId, long snapshotId, long jobRoleId, boolean includeExperiences,
			boolean showNickname, LocalDateTime expiresAt, LocalDateTime revokedAt, String ownerNickname) {
	}

	public record ShareRow(long id, long jobRoleId, String jobRoleName, LocalDateTime expiresAt, LocalDateTime revokedAt,
			LocalDateTime createdAt, LocalDateTime lastViewedAt, int viewCount, boolean includeExperiences,
			boolean showNickname, String tokenHash, String tokenEnc) {

		/** 암호화 값·해시가 로그에 남지 않게 가린다. */
		@Override
		public String toString() {
			return "ShareRow[id=" + id + ", jobRoleId=" + jobRoleId + "]";
		}

	}

	/** 내 공유 행의 상태와 복사용 값(연장·복사용 주소). */
	public record ShareOwned(long id, String tokenHash, String tokenEnc, LocalDateTime expiresAt, LocalDateTime revokedAt) {

		@Override
		public String toString() {
			return "ShareOwned[id=" + id + "]";
		}

	}

	/** 근거 경험 한 건의 역량 태그 한 개. */
	public record SharedExperienceRow(long experienceId, LocalDate doneDate, String type, String task, String competencyName,
			int level) {
	}

}
