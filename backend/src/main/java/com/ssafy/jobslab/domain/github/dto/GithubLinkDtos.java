package com.ssafy.jobslab.domain.github.dto;

import java.time.LocalDateTime;
import java.util.List;

import jakarta.validation.constraints.NotBlank;

/**
 * JL16a 경험 기록의 GitHub 근거 링크 요청·응답과 DB 행 (WD-01). 설계: docs/ares-0410/decisions/2026-12-04-JL15-JL16-설계.md 3절
 * <p>
 * 링크는 S-08 에 표시만 한다. 분석 점수·AI 브리핑·공유 화면은 이 테이블을 읽지 않는다(결정 5번).
 * kind 의 값 검사는 DB CHECK 가 없어서 서버가 한다(GithubLinkUrl 이 REPO·PR 만 만든다).
 */
public final class GithubLinkDtos {

	/** 경험 하나에 붙일 수 있는 링크 수 (설계 3.3). 넘으면 409 LINK_LIMIT. */
	public static final int MAX_LINKS_PER_EXPERIENCE = 10;

	private GithubLinkDtos() {
	}

	/** 링크 붙이기. 주소 규칙 검사는 GithubLinkUrl 이 한다(400 INVALID_GITHUB_URL). 비어 있으면 400 VALIDATION_FAILED. */
	public record AddRequest(@NotBlank(message = "GitHub 주소를 입력해 주세요.") String url) {
	}

	/** 링크 한 건. 응답에는 회원 id·경험 id 가 없다. number 는 PR 일 때만 있다. */
	public record GithubLinkItem(long id, String kind, String owner, String repo, Integer number, String url) {
	}

	public record GithubLinkListResponse(List<GithubLinkItem> items) {
	}

	/** 내 링크 한 건과 붙어 있는 경험. 같은 주소가 여러 경험에 있으면 여러 건이다(화면이 주소로 묶는다). SELECT 칸 순서를 맞춘다. */
	public record MyGithubLink(long id, String kind, String owner, String repo, Integer number, String url, long experienceId,
			String experienceTitle) {
	}

	public record MyGithubLinksResponse(List<MyGithubLink> items) {
	}

	// ---- DB 행. SELECT 칸 순서를 GithubLinkMapper.xml 과 맞춘다 (결과는 record 생성자에 칸 순서대로 들어간다). ----

	public record GithubLinkRow(long id, String kind, String owner, String repo, Integer prNumber, String url) {
	}

	/** 새 링크 행. */
	public static final class GithubLinkWrite {

		private Long id;
		private final long experienceId;
		private final long userId;
		private final String kind;
		private final String url;
		private final String owner;
		private final String repo;
		private final Integer prNumber;
		private final LocalDateTime createdAt;

		public GithubLinkWrite(long experienceId, long userId, String kind, String url, String owner, String repo,
				Integer prNumber, LocalDateTime createdAt) {
			this.experienceId = experienceId;
			this.userId = userId;
			this.kind = kind;
			this.url = url;
			this.owner = owner;
			this.repo = repo;
			this.prNumber = prNumber;
			this.createdAt = createdAt;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getExperienceId() {
			return experienceId;
		}

		public long getUserId() {
			return userId;
		}

		public String getKind() {
			return kind;
		}

		public String getUrl() {
			return url;
		}

		public String getOwner() {
			return owner;
		}

		public String getRepo() {
			return repo;
		}

		public Integer getPrNumber() {
			return prNumber;
		}

		public LocalDateTime getCreatedAt() {
			return createdAt;
		}

	}

}
