package com.ssafy.jobslab.domain.ai.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper;
import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper.BaselineRow;
import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper.JobRoleRow;
import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper.NcsRow;
import com.ssafy.jobslab.domain.ai.mapper.JobCompareMapper.RequirementRow;
import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.ObjectMapper;

/**
 * 직무 비교(D4, JOB_COMPARE) 근거 컨텍스트. 직무 둘의 근거 조각(NCS-·BASE-·REQ- id)을 모아
 * AI 입력 JSON 과 직무별 허용 id 를 돌려준다. 프롬프트·검증·접수·AI 호출은 여기서 하지 않는다.
 * <p>
 * 작은 id 가 a, 큰 id 가 b 다(같은 두 직무는 순서와 상관없이 같은 입력·같은 JSON). 커리어넷은 쓰지 않는다.
 */
@Component
public class JobCompareContext {

	static final int MAX_NCS = 8;
	static final int MAX_BASE = 10;
	static final int MAX_REQ = 8;
	static final int MAX_REQ_PER_POSTING = 2;
	/** 걸러내기 전 후보 수. 필수 우선·id 순으로 가져오므로 직무당 8개를 채우기에 충분하다. */
	static final int REQ_CANDIDATES = 500;
	static final int MAX_TEXT = 200;

	/** record 는 선언한 칸 순서(key, label)대로 직렬화돼 JVM 이 달라도 JSON 이 같다. Map.of 는 순서가 실행마다 달라질 수 있어 쓰지 않는다. */
	record Aspect(String key, String label) {
	}

	private static final List<Aspect> ASPECTS = List.of(
			new Aspect("WORK", "하는 일"),
			new Aspect("COMPETENCY", "필요한 역량"),
			new Aspect("POSTING", "공고가 요구하는 것"));

	private final JobCompareMapper mapper;
	private final ObjectMapper objectMapper;

	public JobCompareContext(JobCompareMapper mapper, ObjectMapper objectMapper) {
		this.mapper = mapper;
		this.objectMapper = objectMapper;
	}

	/**
	 * @param inputJson 모델에 보내는 데이터(캐시 해시도 이 값으로)
	 * @param allowedIdsByRole 직무 키("a"·"b")별로 응답에 써도 되는 근거 id
	 * @param jobRoles a·b 순서의 직무 id·이름
	 * @param emptyRoleKeys 근거가 하나도 없는 직무 키. 접수 단계가 409 JOB_COMPARE_EVIDENCE_EMPTY 로 쓴다(여기서는 던지지 않는다)
	 */
	public record Input(String inputJson, Map<String, Set<String>> allowedIdsByRole, List<RoleRef> jobRoles,
			List<String> emptyRoleKeys) {
	}

	public record RoleRef(String key, long id, String name) {
	}

	/** 같은 직무 둘이거나 없는 직무면 400 JOB_COMPARE_INVALID. */
	public Input build(long roleIdA, long roleIdB) {
		if (roleIdA == roleIdB) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "JOB_COMPARE_INVALID", "서로 다른 직무 두 개를 골라 주세요.");
		}
		long lo = Math.min(roleIdA, roleIdB);
		long hi = Math.max(roleIdA, roleIdB);
		Map<Long, JobRoleRow> found = new LinkedHashMap<>();
		for (JobRoleRow r : mapper.findJobRoles(List.of(lo, hi))) {
			found.put(r.id(), r);
		}
		if (found.size() != 2) {
			throw ApiException.notFound("JOB_ROLE_NOT_FOUND", "직무를 찾을 수 없어요.");
		}

		Map<String, Set<String>> allowed = new LinkedHashMap<>();
		List<RoleRef> refs = new ArrayList<>();
		List<String> empty = new ArrayList<>();
		List<Map<String, Object>> roles = new ArrayList<>();
		String[] keys = { "a", "b" };
		long[] ids = { lo, hi };
		for (int i = 0; i < 2; i++) {
			JobRoleRow role = found.get(ids[i]);
			Set<String> allowedIds = new LinkedHashSet<>();
			List<Map<String, Object>> evidence = new ArrayList<>();
			for (NcsRow n : mapper.findNcsUnits(role.id(), MAX_NCS)) {
				evidence.add(item(allowedIds, "NCS-" + n.id(), "NCS", n.unitName(), cut(n.definition()), null));
			}
			for (BaselineRow b : mapper.findBaselines(role.id(), MAX_BASE)) {
				evidence.add(item(allowedIds, "BASE-" + b.id(), "BASE", b.unitName(), cut(b.elementName()), null));
			}
			for (RequirementRow q : pickRequirements(mapper.findRequirements(role.id(), REQ_CANDIDATES))) {
				evidence.add(item(allowedIds, "REQ-" + q.id(), "REQ", q.skillName(), cut(q.quote()), q.requirementType()));
			}
			Map<String, Object> m = new LinkedHashMap<>();
			m.put("key", keys[i]);
			m.put("jobRole", role.name());
			putIfPresent(m, "description", cut(role.description()));
			m.put("evidence", evidence);
			roles.add(m);
			allowed.put(keys[i], allowedIds);
			refs.add(new RoleRef(keys[i], role.id(), role.name()));
			if (evidence.isEmpty()) {
				empty.add(keys[i]);
			}
		}
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("aspects", ASPECTS);
		data.put("roles", roles);
		return new Input(objectMapper.writeValueAsString(data), allowed, refs, empty);
	}

	/** 후보(필수 우선·id 순)에서 같은 기술은 한 번만, 공고당 2개까지, 모두 합쳐 8개까지 고른다. */
	static List<RequirementRow> pickRequirements(List<RequirementRow> candidates) {
		Set<Long> skills = new LinkedHashSet<>();
		Map<Long, Integer> perPosting = new LinkedHashMap<>();
		List<RequirementRow> picked = new ArrayList<>();
		for (RequirementRow q : candidates) {
			if (picked.size() >= MAX_REQ) {
				break;
			}
			if (skills.contains(q.skillId()) || perPosting.getOrDefault(q.postingId(), 0) >= MAX_REQ_PER_POSTING) {
				continue;
			}
			skills.add(q.skillId());
			perPosting.merge(q.postingId(), 1, Integer::sum);
			picked.add(q);
		}
		return picked;
	}

	private static Map<String, Object> item(Set<String> allowedIds, String id, String type, String title, String text,
			String requirementType) {
		allowedIds.add(id);
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("id", id);
		m.put("type", type);
		putIfPresent(m, "title", title);
		putIfPresent(m, "requirementType", requirementType);
		putIfPresent(m, "text", text);
		return m;
	}

	private static void putIfPresent(Map<String, Object> map, String key, Object value) {
		if (value != null) {
			map.put(key, value);
		}
	}

	private static String cut(String text) {
		if (text == null) {
			return null;
		}
		String s = text.strip();
		if (s.isEmpty()) {
			return null;
		}
		return s.length() <= MAX_TEXT ? s : s.substring(0, MAX_TEXT) + "…";
	}

}
