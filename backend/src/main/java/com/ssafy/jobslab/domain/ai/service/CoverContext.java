package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.HelperCompetencyRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.HelperExperienceRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.HelperPostingRow;
import com.ssafy.jobslab.domain.ai.mapper.AiJobMapper;
import com.ssafy.jobslab.domain.posting.dto.PostingDtos.RequirementRow;
import com.ssafy.jobslab.domain.posting.mapper.PostingMapper;
import com.ssafy.jobslab.global.error.ApiException;

/**
 * S-35 자소서 초안·첨삭이 같이 쓰는 입력: 공고 제목·회사·직무, 승인된 요구 역량(최대 20개), 내 경험(기본은 최근 15건, 화면에서 고른 id 가 오면 그중 내 것만 최대 15건, 산출물 링크 제외).
 * POSTING_HELPER 와 같은 범위·건수 규칙이다. 공고 본문과 요구의 인용 문장은 보내지 않는다.
 */
@Component
public class CoverContext {

	/** 첨삭·다시 쓰기에 보내는 경험 글의 최대 글자 수. 제목(200자)만으로는 무엇을 했는지 알 수 없는 긴 기록을 위한 것이다. */
	static final int MAX_DETAIL = 1000;

	private final AiJobMapper aiJobMapper;
	private final PostingMapper postingMapper;
	private final PostingHelperPrompt postingHelperPrompt;

	public CoverContext(AiJobMapper aiJobMapper, PostingMapper postingMapper, PostingHelperPrompt postingHelperPrompt) {
		this.aiJobMapper = aiJobMapper;
		this.postingMapper = postingMapper;
		this.postingHelperPrompt = postingHelperPrompt;
	}

	/**
	 * @param postingData 모델에 보내는 공고 {title, company, jobRole}
	 * @param shownRequirements 모델에 보낸 요구 행 (필수 → 우대 → 구분 없음, id 순)
	 * @param requirements 모델에 보내는 요구 목록 [{id:"REQ-1", name, competency, type}]
	 * @param experiences 모델에 보내는 경험 목록 [{id:"EXP-1", date, type, title, competencies}]
	 * @param requirementNames 응답에 써도 되는 요구 id → 이름
	 * @param experienceTitles 응답에 써도 되는 경험 id → 제목
	 * @param experienceTexts 경험 id → 모델에 보낸 경험 글(제목 + 역량 이름). 문단이 쓴 기술이 인용한 경험에 있는지 볼 때 쓴다
	 * @param detailedExperiences 첨삭·다시 쓰기에 보내는 경험 목록. 제목에서 잘린 긴 기록은 detail 에 앞부분을 더 넣는다
	 * @param detailTexts detail 로 보낸 글. 첨삭·다시 쓰기의 숫자 검사에 더한다
	 * @param readableTexts 숫자 검사에 쓰는, 사람이 읽는 입력 텍스트 (id·날짜는 넣지 않는다)
	 * @param evidencedCompetencies 내 경험에 태그가 있는 역량 id
	 */
	public record Data(long postingId, Map<String, String> postingData, List<RequirementRow> shownRequirements,
			List<Map<String, Object>> requirements, List<Map<String, Object>> experiences,
			Map<String, String> requirementNames, Map<String, String> experienceTitles,
			Map<String, String> experienceTexts, List<Map<String, Object>> detailedExperiences, List<String> detailTexts,
			List<String> readableTexts, Set<Long> evidencedCompetencies) {

		public boolean hasExperience() {
			return !experiences.isEmpty();
		}
	}

	/** 요청 때와 실행 때 모두 쓰는 공고 검사: 404 · 409 EVAL_POSTING_LOCKED · 409 POSTING_REQUIREMENTS_EMPTY. */
	public HelperPostingRow requireUsablePosting(long postingId) {
		return postingHelperPrompt.requireUsable(postingId);
	}

	/** 초안은 경험이 하나도 없으면 쓸 근거가 없어서 409 COVER_EXPERIENCE_EMPTY. */
	public void requireExperience(long userId) {
		requireExperience(userId, null);
	}

	/** experienceIds 가 null 이면 최근 경험, 있으면 그중 내 경험만 센다. 걸러서 0건이면 409 COVER_EXPERIENCE_EMPTY. */
	public void requireExperience(long userId, List<Long> experienceIds) {
		if (loadExperiences(userId, experienceIds, 1).isEmpty()) {
			throw new ApiException(HttpStatus.CONFLICT, "COVER_EXPERIENCE_EMPTY",
					"경험 기록이 있어야 자소서 초안을 만들 수 있어요. 경험을 먼저 기록해 주세요.");
		}
	}

	/** experienceIds 가 null 이면 최근 15건, 있으면 그중 내 경험만 같은 최근 순으로 최대 15건. 비어 있으면 DB 를 부르지 않는다. */
	private List<HelperExperienceRow> loadExperiences(long userId, List<Long> experienceIds, int limit) {
		if (experienceIds == null) {
			return aiJobMapper.findRecentExperiencesForHelper(userId, limit);
		}
		if (experienceIds.isEmpty()) {
			return List.of();
		}
		return aiJobMapper.findSelectedExperiencesForHelper(userId, experienceIds, limit);
	}

	public Data build(long userId, long postingId) {
		return build(userId, postingId, null);
	}

	public Data build(long userId, long postingId, List<Long> experienceIds) {
		HelperPostingRow posting = requireUsablePosting(postingId);
		List<RequirementRow> requirements = postingMapper.findRequirements(List.of(postingId));
		List<RequirementRow> shown = requirements.stream()
				.sorted(Comparator.comparingInt((RequirementRow r) -> typeRank(r.requirementType()))
						.thenComparingLong(RequirementRow::id))
				.limit(PostingHelperPrompt.MAX_REQUIREMENTS).toList();

		List<String> readable = new ArrayList<>(List.of(posting.title(), posting.company(), posting.jobRoleName()));
		Map<String, String> requirementNames = new LinkedHashMap<>();
		List<Map<String, Object>> reqData = new ArrayList<>();
		for (RequirementRow r : shown) {
			String id = "REQ-" + r.id();
			String name = requirementName(r);
			requirementNames.put(id, name);
			readable.add(name);
			readable.add(r.competencyName());
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", id);
			m.put("name", name);
			m.put("competency", r.competencyName());
			m.put("type", r.requirementType());
			reqData.add(m);
		}

		List<HelperExperienceRow> experiences = loadExperiences(userId, experienceIds,
				PostingHelperPrompt.MAX_EXPERIENCES);
		Map<Long, List<String>> competencyNames = experiences.isEmpty() ? Map.of()
				: aiJobMapper.findExperienceCompetencyNames(experiences.stream().map(HelperExperienceRow::id).toList())
						.stream().collect(Collectors.groupingBy(HelperCompetencyRow::experienceId,
								Collectors.mapping(HelperCompetencyRow::name, Collectors.toList())));
		Map<String, String> experienceTitles = new LinkedHashMap<>();
		Map<String, String> experienceTexts = new LinkedHashMap<>();
		List<Map<String, Object>> expData = new ArrayList<>();
		List<Map<String, Object>> detailed = new ArrayList<>();
		List<String> detailTexts = new ArrayList<>();
		for (HelperExperienceRow e : experiences) {
			String id = "EXP-" + e.id();
			String title = cut(e.task());
			experienceTitles.put(id, title);
			readable.add(title);
			List<String> names = competencyNames.getOrDefault(e.id(), List.of());
			readable.addAll(names);
			experienceTexts.put(id, title == null ? String.join("\n", names) : String.join("\n", title, String.join("\n", names)));
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("id", id);
			m.put("date", e.doneDate().toString()); // 날짜는 모델에 주되 숫자 검사 집합에는 넣지 않는다
			m.put("type", e.type());
			m.put("title", title);
			m.put("competencies", names);
			expData.add(m);
			String full = e.task() == null ? "" : e.task().strip();
			if (full.length() <= PostingHelperPrompt.MAX_TEXT) {
				detailed.add(m);
				continue;
			}
			String detail = cut(full, MAX_DETAIL);
			detailTexts.add(detail);
			Map<String, Object> withDetail = new LinkedHashMap<>(m);
			withDetail.put("detail", detail);
			detailed.add(withDetail);
		}

		Map<String, String> postingData = new LinkedHashMap<>();
		postingData.put("title", posting.title());
		postingData.put("company", posting.company());
		postingData.put("jobRole", posting.jobRoleName());
		return new Data(postingId, postingData, shown, reqData, expData, requirementNames, experienceTitles,
				experienceTexts, detailed, detailTexts, readable, evidencedCompetencies(userId, experienceIds, experiences));
	}

	/**
	 * '내 경험에 있는 역량'(첨삭의 hasExperience 등). 고른 경험이 없으면(null) 내 경험 전체, 있으면 모델에 보내는 고른 경험의 역량만 센다.
	 * 뺀 경험이 근거로 계속 쓰이지 않게 한다.
	 */
	private Set<Long> evidencedCompetencies(long userId, List<Long> experienceIds, List<HelperExperienceRow> experiences) {
		if (experienceIds == null) {
			return Set.copyOf(postingMapper.findEvidencedCompetencyIds(userId));
		}
		if (experiences.isEmpty()) {
			return Set.of();
		}
		return Set.copyOf(aiJobMapper.findCompetencyIdsOfExperiences(experiences.stream().map(HelperExperienceRow::id).toList()));
	}

	/**
	 * 모델에 보낸 요구 중 기술(skill)이 있는 것의 이름 → 그 이름과 기술 별칭 목록. 같은 이름은 한 번만. 역량 이름만 있는 요구(기술 없음)는
	 * 기술 이름이 아니라서 넣지 않는다.
	 */
	Map<String, List<String>> skillTerms(Data c) {
		List<Long> skillIds = c.shownRequirements().stream().map(RequirementRow::skillId).filter(java.util.Objects::nonNull)
				.distinct().toList();
		if (skillIds.isEmpty()) {
			return Map.of();
		}
		Map<Long, List<String>> aliases = aiJobMapper.findSkillAliases(skillIds).stream().collect(Collectors
				.groupingBy(AiJobDtos.SkillAliasRow::skillId, Collectors.mapping(AiJobDtos.SkillAliasRow::alias, Collectors.toList())));
		Map<String, List<String>> terms = new LinkedHashMap<>();
		for (RequirementRow r : c.shownRequirements()) {
			if (r.skillId() == null) {
				continue;
			}
			String name = requirementName(r);
			List<String> list = terms.computeIfAbsent(name, k -> new ArrayList<>(List.of(name)));
			for (String alias : aliases.getOrDefault(r.skillId(), List.of())) {
				if (!list.contains(alias)) {
					list.add(alias);
				}
			}
		}
		return terms;
	}

	static String requirementName(RequirementRow r) {
		return r.skillName() != null && !r.skillName().isBlank() ? r.skillName() : r.competencyName();
	}

	static int typeRank(String type) {
		return switch (type) {
			case "REQUIRED" -> 0;
			case "PREFERRED" -> 1;
			default -> 2;
		};
	}

	private static String cut(String text) {
		return text == null ? null : cut(text.strip(), PostingHelperPrompt.MAX_TEXT);
	}

	private static String cut(String text, int max) {
		return text.length() <= max ? text : text.substring(0, max) + "…";
	}

}
