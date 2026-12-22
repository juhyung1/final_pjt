package com.ssafy.jobslab.domain.posting.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.posting.dto.PostingDtos;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.InterestRoleRow;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.PostingDetail;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.PostingItem;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.PostingRow;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.RequirementRow;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.SearchCondition;
import com.ssafy.jobslab.domain.posting.mapper.PostingMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * 등록 공고 검색·상세 (JL03). 거르기와 마감·최신 정렬은 SQL 이, 추천순은 서버가 한다.
 * 추천순: 관심 직무 공고 먼저(최신 분석의 두 축 점수 합이 높은 직무부터) → 근거 일치율 내림차순 → 마감 임박순.
 */
@Service
@Transactional(readOnly = true)
public class PostingService {

	public static final String SORT_DEADLINE = "deadline";
	public static final String SORT_LATEST = "latest";
	public static final String SORT_RECOMMENDED = "recommended";

	static final int MAX_PAGE_SIZE = 50;
	/** 한 번에 거를 수 있는 기술 수(중복은 하나로 센다). */
	static final int MAX_SKILLS = 10;
	/** 근거 일치율에서 필수 역량의 가중치. 우대·미표기는 1. */
	static final int REQUIRED_WEIGHT = 2;

	private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	private static final Set<String> SORTS = Set.of(SORT_DEADLINE, SORT_LATEST, SORT_RECOMMENDED);
	private static final Set<String> CAREERS = Set.of("NEWCOMER", "EXPERIENCED", "ANY");
	private static final Set<String> REQUIREMENT_TYPES = Set.of("REQUIRED", "PREFERRED", "ANY");

	private final PostingMapper mapper;
	private final Clock clock;

	@Autowired
	public PostingService(PostingMapper mapper) {
		this(mapper, Clock.system(SEOUL));
	}

	PostingService(PostingMapper mapper, Clock clock) {
		this.mapper = mapper;
		this.clock = clock;
	}

	/** 로그인이 필요한 조건(추천순, gapOnly)인지. 컨트롤러가 이걸 보고 회원 id 를 구한다. */
	public static boolean needsLogin(String sort, boolean gapOnly) {
		return gapOnly || SORT_RECOMMENDED.equals(sort);
	}

	/** 검색 조건 값을 먼저 검사한다. 로그인 확인(401)보다 형식 오류(400)를 먼저 알려 준다. */
	public static void validate(String sort, String career, List<String> requirementType, List<Long> skillIds, int page,
			int size) {
		if (!SORTS.contains(sort)) {
			throw badRequest("INVALID_SORT", "sort 는 deadline·latest·recommended 중 하나로 주세요.");
		}
		if (career != null && !CAREERS.contains(career)) {
			throw badRequest("INVALID_CAREER", "career 는 NEWCOMER·EXPERIENCED·ANY 중 하나로 주세요.");
		}
		if (requirementTypes(requirementType).stream().anyMatch(t -> !REQUIREMENT_TYPES.contains(t))) {
			throw badRequest("INVALID_REQUIREMENT_TYPE", "requirementType 은 REQUIRED·PREFERRED·ANY 중 하나로 주세요.");
		}
		if (distinctSkillIds(skillIds).size() > MAX_SKILLS) {
			throw badRequest("TOO_MANY_SKILLS", "skillId 는 최대 " + MAX_SKILLS + "개까지 보낼 수 있어요.");
		}
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
			throw badRequest("INVALID_PAGE", "page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
	}

	/**
	 * userId 는 추천순·gapOnly 에 쓰는 회원(로그인 필수일 때만), viewerId 는 관심 공고 표시(scrapped)에 쓰는 지금 보는 회원(비회원 null).
	 */
	public PageResponse<PostingItem> search(Long userId, Long viewerId, Long jobRoleId, String keyword,
			List<Long> skillIds, Long competencyId, List<String> requirementType, String career, boolean gapOnly,
			boolean includeExpired, boolean alwaysOpen, String sort, int page, int size) {
		validate(sort, career, requirementType, skillIds, page, size);
		LocalDate today = LocalDate.now(clock);
		SearchCondition condition = new SearchCondition(jobRoleId, blankToNull(keyword),
				distinctSkillIds(skillIds), competencyId, skillRequirementTypes(requirementType), "ANY".equals(career) ? null : career, gapOnly, userId,
				includeExpired, alwaysOpen, today, sort);
		long total = mapper.countPostings(condition);

		Map<Long, Long> scrapIds = scrapIds(viewerId);
		if (SORT_RECOMMENDED.equals(sort)) {
			return recommended(userId, condition, today, page, size, total, scrapIds);
		}
		List<PostingRow> rows = mapper.findPostings(condition, page * size, size);
		Map<Long, List<RequirementRow>> requirements = requirementsByPosting(ids(rows));
		List<PostingItem> content = rows.stream()
				.map(p -> PostingDtos.item(p, expired(p, today), requirements.getOrDefault(p.id(), List.of()), null,
						scrapIds.get(p.id())))
				.toList();
		return new PageResponse<>(content, page, size, total);
	}

	/** viewerId: 지금 보는 회원(비회원 null). 관심 공고로 저장했으면 scrapped=true 이고 scrapId 에 그 id. */
	public PostingDetail get(long id, Long viewerId) {
		PostingRow posting = mapper.findPosting(id)
				.orElseThrow(() -> ApiException.notFound("POSTING_NOT_FOUND", "공고를 찾을 수 없어요."));
		List<RequirementRow> requirements = mapper.findRequirements(List.of(id));
		return PostingDtos.detail(posting, expired(posting, LocalDate.now(clock)), mapper.findBody(id), mapper.findAiSummary(id), requirements,
				viewerId == null ? null : mapper.findScrapId(viewerId, id));
	}

	/** 공고 id → 이 회원의 관심 공고 id. 비회원이면 비어 있다. */
	private Map<Long, Long> scrapIds(Long viewerId) {
		Map<Long, Long> scrapIds = new HashMap<>();
		if (viewerId != null) {
			mapper.findScrapIds(viewerId).forEach(row -> scrapIds.put(row.postingId(), row.scrapId()));
		}
		return scrapIds;
	}

	private PageResponse<PostingItem> recommended(long userId, SearchCondition condition, LocalDate today, int page,
			int size, long total, Map<Long, Long> scrapIds) {
		// 마감 임박순으로 모두 받아 안정 정렬하므로, 앞 기준이 같으면 마감 임박순이 남는다.
		List<PostingRow> rows = mapper.findPostings(condition, 0, null);
		Map<Long, List<RequirementRow>> requirements = requirementsByPosting(ids(rows));
		Set<Long> evidenced = new HashSet<>(mapper.findEvidencedCompetencyIds(userId));
		Map<Long, BigDecimal> interest = new HashMap<>();
		for (InterestRoleRow role : mapper.findInterestRoles(userId)) {
			interest.put(role.jobRoleId(), zero(role.experienceScore()).add(zero(role.preferenceScore())));
		}

		List<PostingItem> items = new ArrayList<>();
		for (PostingRow p : rows) {
			List<RequirementRow> reqs = requirements.getOrDefault(p.id(), List.of());
			items.add(PostingDtos.item(p, expired(p, today), reqs, matchRate(reqs, evidenced), scrapIds.get(p.id())));
		}
		Comparator<PostingItem> order = Comparator
				.comparing((PostingItem i) -> !interest.containsKey(i.jobRoleId()))
				.thenComparing(i -> interest.getOrDefault(i.jobRoleId(), BigDecimal.ZERO), Comparator.reverseOrder())
				.thenComparing(i -> i.matchRate() == null ? -1.0 : i.matchRate(), Comparator.reverseOrder());
		items.sort(order);

		int from = (int) Math.min((long) page * size, items.size());
		int to = Math.min(from + size, items.size());
		return new PageResponse<>(List.copyOf(items.subList(from, to)), page, size, total);
	}

	/**
	 * 근거 일치율 = 근거 있는 요구 역량의 가중치 합 / 요구 역량 가중치 합 (0~1, 소수 셋째 자리).
	 * 한 공고가 같은 역량을 여러 번 요구하면 1개로 보고, 그중 하나라도 필수면 필수 가중치를 준다.
	 * 확정된 요구 역량이 없으면 null.
	 */
	static Double matchRate(List<RequirementRow> requirements, Set<Long> evidenced) {
		Map<Long, Integer> weights = new LinkedHashMap<>();
		for (RequirementRow r : requirements) {
			int weight = "REQUIRED".equals(r.requirementType()) ? REQUIRED_WEIGHT : 1;
			weights.merge(r.competencyId(), weight, Math::max);
		}
		if (weights.isEmpty()) {
			return null;
		}
		int total = 0;
		int matched = 0;
		for (Map.Entry<Long, Integer> e : weights.entrySet()) {
			total += e.getValue();
			if (evidenced.contains(e.getKey())) {
				matched += e.getValue();
			}
		}
		return BigDecimal.valueOf(matched).divide(BigDecimal.valueOf(total), 3, RoundingMode.HALF_UP).doubleValue();
	}

	private Map<Long, List<RequirementRow>> requirementsByPosting(Collection<Long> postingIds) {
		Map<Long, List<RequirementRow>> map = new HashMap<>();
		if (postingIds.isEmpty()) {
			return map;
		}
		for (RequirementRow r : mapper.findRequirements(postingIds)) {
			map.computeIfAbsent(r.postingId(), id -> new ArrayList<>()).add(r);
		}
		return map;
	}

	private static List<Long> ids(List<PostingRow> rows) {
		return rows.stream().map(PostingRow::id).toList();
	}

	private static boolean expired(PostingRow p, LocalDate today) {
		return p.expiresAt() != null && p.expiresAt().isBefore(today);
	}

	private static BigDecimal zero(BigDecimal value) {
		return value == null ? BigDecimal.ZERO : value;
	}

	/** 기술 id 에서 null 과 중복을 빼고 받은 순서를 지킨다. 없으면 빈 목록(매퍼가 거르지 않는다). */
	private static List<Long> distinctSkillIds(List<Long> skillIds) {
		return skillIds == null ? List.of() : skillIds.stream().filter(id -> id != null).distinct().toList();
	}

	/** 기술에 적용할 요구 종류. ANY·생략은 null 이라 종류를 거르지 않는다. */
	/** 빈 값을 버리고 중복을 없앤다. 반복(?requirementType=A&requirementType=B)과 쉼표 둘 다 스프링이 목록으로 만든다. */
	private static List<String> requirementTypes(List<String> requirementType) {
		return requirementType == null ? List.of()
				: requirementType.stream().filter(t -> t != null && !t.isBlank()).distinct().toList();
	}

	/** 매퍼에 줄 요구 종류. 비어 있거나 ANY 가 들어 있으면 거르지 않고, 아니면 고른 REQUIRED·PREFERRED 만 담는다. */
	private static List<String> skillRequirementTypes(List<String> requirementType) {
		List<String> types = requirementTypes(requirementType);
		return types.contains("ANY") ? List.of() : types;
	}

	private static String blankToNull(String value) {
		return value == null || value.isBlank() ? null : value.trim();
	}

	private static ApiException badRequest(String code, String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, code, message);
	}

}
