package com.ssafy.jobslab.domain.ai.service;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;

import com.ssafy.jobslab.global.error.ApiException;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 직무 비교(D4, JOB_COMPARE) 요청의 검증과 작업 입력 저장 모양.
 * <p>
 * 비교할 직무 둘은 ai_job 에 칸이 하나뿐이라(job_role_id) 작은 id 는 거기에, 두 id 는 모두 ai_result 에 validated=false 로
 * 둔다({"input": {"jobRoleIds": [작은 id, 큰 id]}}, 자소서 {@link CoverRequests} 와 같은 방식). 성공하면 같은 행을 결과로 덮고,
 * 결과의 jobRoles 에 두 id 가 남는다. 실패한 작업은 다시 시도하려고 입력이 남는다.
 */
public final class JobCompareRequests {

	private JobCompareRequests() {
	}

	/** 직무 쌍. low 가 high 보다 작다(결과의 a, b). */
	public record Pair(long low, long high) {

		public List<Long> ids() {
			return List.of(low, high);
		}
	}

	/** 2개이고 null·0 이하가 없고 서로 다르면 작은 id 가 앞에 오는 쌍. 아니면 400 JOB_COMPARE_INVALID. */
	public static Pair normalize(List<Long> jobRoleIds) {
		if (jobRoleIds == null || jobRoleIds.size() != 2 || jobRoleIds.stream().anyMatch(id -> id == null || id <= 0)
				|| jobRoleIds.get(0).equals(jobRoleIds.get(1))) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "JOB_COMPARE_INVALID", "서로 다른 직무 두 개를 골라 주세요.");
		}
		long first = jobRoleIds.get(0);
		long second = jobRoleIds.get(1);
		return new Pair(Math.min(first, second), Math.max(first, second));
	}

	/** ai_result 에 둘 작업 입력. */
	public static String payload(ObjectMapper objectMapper, Pair pair) {
		return objectMapper.writeValueAsString(Map.of("input", Map.of("jobRoleIds", pair.ids())));
	}

	/**
	 * 저장된 입력이나 결과에서 직무 쌍을 읽는다. 입력이 결과로 덮였으면 결과의 jobRoles(a, b 순서)에서 읽는다. 읽을 수 없으면 null.
	 */
	public static Pair readPair(ObjectMapper objectMapper, String body) {
		JsonNode root = AiJobService.readBody(objectMapper, body);
		JsonNode ids = root.path("input").path("jobRoleIds");
		if (ids.isArray() && ids.size() == 2) {
			return new Pair(ids.get(0).asLong(), ids.get(1).asLong());
		}
		JsonNode roles = root.path("jobRoles");
		if (roles.isArray() && roles.size() == 2) {
			return new Pair(roles.get(0).path("id").asLong(), roles.get(1).path("id").asLong());
		}
		return null;
	}

}
