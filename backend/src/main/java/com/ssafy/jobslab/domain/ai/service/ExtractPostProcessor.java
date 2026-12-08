package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

/**
 * extract-v6 후처리: 검증을 통과한 AI 항목에, 허용 목록 이름이 본문에 있는데 AI 가 뽑지 않은 것을 유형 UNSPECIFIED 로 더한다
 * (05 문서 3.4). AI 호출은 늘지 않는다. 추가하는 항목은 AI 항목과 같은 모양이고 인용은 그 이름이 처음 나오는 본문 한 줄이라
 * 저장 때 같은 인용 검사·기술 매핑(이름·별칭)을 그대로 지난다.
 * <p>
 * 건너뛰는 경우: 본문에 한 단어로 없음 (containsName: Go ≠ Google), AI 가 이미 뽑은 같은 기술 (별칭 포함),
 * 사전(skill)에 없어서 역량을 알 수 없음 (AI 항목은 모델이 역량을 골라 새 기술을 만들지만 여기는 고를 주체가 없다),
 * 이름이 든 줄이 인용 한도(300자)를 넘음. AI 항목 30개 한도(MAX_ITEMS)와 별개로 더한다.
 */
public final class ExtractPostProcessor {

	private ExtractPostProcessor() {
	}

	/** 기술 사전의 한 행: 기술 id 와 그 기술이 속한 역량 id. */
	public record SkillRef(long id, Long competencyId) {
	}

	/** 이름·별칭으로 기술을 찾는다 (AiJobMapper.findSkillIdByName 과 같은 규칙). 없으면 빈 값. */
	@FunctionalInterface
	public interface SkillLookup {

		Optional<SkillRef> find(String name);
	}

	@SuppressWarnings("unchecked")
	public static ValidationResult addAllowListItems(ValidationResult result, String body, List<String> allowNames,
			Set<Long> competencyIds, SkillLookup lookup) {
		if (!result.ok()) {
			return result;
		}
		Map<String, Object> out = new LinkedHashMap<>(result.body());
		List<Map<String, Object>> requirements = new ArrayList<>((List<Map<String, Object>>) out.get("requirements"));
		Set<String> seen = new HashSet<>();
		for (Map<String, Object> item : requirements) {
			if (item.get("skill") instanceof String skill) {
				seen.addAll(keys(skill, lookup.find(skill)));
			}
		}
		for (String name : allowNames) {
			if (!ExtractValidator.containsName(body, name)) {
				continue;
			}
			Optional<SkillRef> ref = lookup.find(name);
			if (ref.isEmpty() || ref.get().competencyId() == null || !competencyIds.contains(ref.get().competencyId())) {
				continue;
			}
			List<String> keys = keys(name, ref);
			if (keys.stream().anyMatch(seen::contains)) {
				continue;
			}
			int[] line = ExtractValidator.lineWithName(body, name, 0);
			if (line == null) {
				continue;
			}
			seen.addAll(keys);
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("competencyId", ref.get().competencyId());
			item.put("skill", name);
			item.put("requirementType", "UNSPECIFIED");
			item.put("quote", body.substring(line[0], line[1]));
			item.put("quoteStart", line[0]);
			item.put("quoteEnd", line[1]);
			requirements.add(item);
		}
		out.put("requirements", requirements);
		return new ValidationResult(out, null);
	}

	/** 같은 기술로 볼 키: 정규화한 이름(대소문자·공백·점·하이픈·밑줄·슬래시 무시)과, 사전에 있으면 기술 id. */
	private static List<String> keys(String name, Optional<SkillRef> ref) {
		List<String> keys = new ArrayList<>(2);
		keys.add("n:" + name.toLowerCase(Locale.ROOT).replaceAll("[\\s.\\-_/]", ""));
		ref.ifPresent(r -> keys.add("s:" + r.id()));
		return keys;
	}

}
