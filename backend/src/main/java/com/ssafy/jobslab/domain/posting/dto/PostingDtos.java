package com.ssafy.jobslab.domain.posting.dto;

import java.time.LocalDate;
import java.util.List;

/** 등록 공고 검색·상세 (JL03). 매퍼 결과 record 는 생성자에 칸 순서대로 들어가므로 XML 의 SELECT 칸 순서와 맞춘다. */
public final class PostingDtos {

	private PostingDtos() {
	}

	/**
	 * 검색 조건. 매퍼 XML 이 필드 이름으로 읽는다.
	 * skillIds 가 비어 있지 않을 때만 skillRequirementTypes(REQUIRED·PREFERRED 중 고른 것, 비어 있으면 전부)을 본다.
	 * skillIds 는 모두(AND) 요구하는 공고만 남긴다. gapOnly 이면 userId 가 있어야 한다.
	 * alwaysOpen 이면 마감일이 없는(expires_at NULL, 상시 채용) 공고만 남긴다.
	 */
	public record SearchCondition(Long jobRoleId, String keyword, List<Long> skillIds, Long competencyId,
			List<String> skillRequirementTypes, String career,
			boolean gapOnly, Long userId, boolean includeExpired, boolean alwaysOpen, LocalDate today,
			String sort) {
	}

	/** 공고 1건의 기본 칸. */
	public record PostingRow(long id, String title, String company, long jobRoleId, String jobRoleName,
			String careerCondition, String sourceUrl, LocalDate publishedAt, LocalDate expiresAt) {
	}

	/** 확정된 요구 역량 1개. 기술로 적힌 요구는 competencyId 를 그 기술의 역량으로 채운다. */
	public record RequirementRow(long id, long postingId, Long skillId, String skillName, long competencyId,
			String competencyName, String requirementType, String quote) {
	}

	/** 관심 직무와 최신 분석의 두 축 점수. 분석이 없거나 보류면 점수가 null 이다. */
	public record InterestRoleRow(long jobRoleId, java.math.BigDecimal experienceScore,
			java.math.BigDecimal preferenceScore) {
	}

	public record RequirementItem(long id, Long skillId, String skillName, long competencyId, String competencyName,
			String requirementType, String quote) {

		static RequirementItem of(RequirementRow row) {
			return new RequirementItem(row.id(), row.skillId(), row.skillName(), row.competencyId(),
					row.competencyName(), row.requirementType(), row.quote());
		}

	}

	/** 목록 1건. matchRate(0~1)는 추천순에서만 채우고, 확정된 요구 역량이 없으면 null 이다. */
	public record PostingItem(long id, String title, String company, long jobRoleId, String jobRoleName,
			String careerCondition, String sourceUrl, LocalDate publishedAt, LocalDate expiresAt, boolean expired,
			List<RequirementItem> requirements, Double matchRate, boolean scrapped, Long scrapId) {
	}

	public record PostingDetail(long id, String title, String company, long jobRoleId, String jobRoleName,
			String careerCondition, String sourceUrl, LocalDate publishedAt, LocalDate expiresAt, boolean expired,
			String body, String aiSummary, List<RequirementItem> requirements, boolean scrapped, Long scrapId) {
	}

	static List<RequirementItem> items(List<RequirementRow> rows) {
		return rows.stream().map(RequirementItem::of).toList();
	}

	/** scrapId: 보는 회원이 저장한 관심 공고의 id(저장 안 했거나 비회원이면 null). 있으면 scrapped=true. */
	public static PostingItem item(PostingRow p, boolean expired, List<RequirementRow> requirements,
			Double matchRate, Long scrapId) {
		return new PostingItem(p.id(), p.title(), p.company(), p.jobRoleId(), p.jobRoleName(), p.careerCondition(),
				p.sourceUrl(), p.publishedAt(), p.expiresAt(), expired, items(requirements), matchRate, scrapId != null,
				scrapId);
	}

	/** scrapId: 보는 회원이 저장한 관심 공고의 id(저장 안 했거나 비회원이면 null). DELETE /api/scraps/{id} 로 취소할 때 쓴다. */
	public static PostingDetail detail(PostingRow p, boolean expired, String body, String aiSummary, List<RequirementRow> requirements,
			Long scrapId) {
		return new PostingDetail(p.id(), p.title(), p.company(), p.jobRoleId(), p.jobRoleName(), p.careerCondition(),
				p.sourceUrl(), p.publishedAt(), p.expiresAt(), expired, body, aiSummary, items(requirements), scrapId != null,
				scrapId);
	}

}
