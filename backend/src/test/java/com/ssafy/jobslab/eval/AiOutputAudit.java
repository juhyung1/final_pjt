package com.ssafy.jobslab.eval;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcTemplate;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobResponse;
import com.ssafy.jobslab.domain.ai.service.AiJobService;

import tools.jackson.databind.JsonNode;

/**
 * WT-04 AI 자동 검사 (05_외부API_AI활용 4.1·5.1). 성공한 BRIEFING·EXPERIMENT·RETRO 작업을 사용자가 조회하는 그대로
 * ({@link AiJobService#get}) 보고, 화면에 보이는 결과만 네 가지로 센다. DB 에는 쓰지 않는다.
 * <ul>
 * <li>출력 필드: 기능별 필수 칸</li>
 * <li>근거 ID 존재·소유권: 접두어가 맞고, 행이 있으면 작업 주인 것 (REQ 는 공개 공고라 검토 통과만)</li>
 * <li>실험 제안 구조·가용 시간: 결과물·완료 조건·회고 질문, 5분 이상, 합이 availableMinutes 이하</li>
 * <li>삭제 근거 재노출: 보이는 결과의 근거 행이 지워졌거나 REQ 가 검토에서 빠졌으면 실패</li>
 * </ul>
 * 결과에는 작업 id·기능·실패 코드·근거 id 만 남기고 사용자 글은 남기지 않는다.
 */
public class AiOutputAudit {

	public static final String FIELDS = "출력 필드";
	public static final String OWNERSHIP = "근거 ID 존재·소유권";
	public static final String PROPOSAL = "실험 제안 구조·가용 시간";
	public static final String REEXPOSED = "삭제 근거 재노출";

	/** 검사 하나의 건수와 실패 목록. */
	public static final class Check {
		int total;
		final List<String> failures = new ArrayList<>();

		public int total() {
			return total;
		}

		public List<String> failures() {
			return failures;
		}
	}

	/** 기능별 작업 수(보임·숨김)와 네 검사. */
	public record Report(Map<String, int[]> jobs, Map<String, Check> checks) {

		public String markdown() {
			StringBuilder sb = new StringBuilder("| 기능 | 성공 작업 | 보임 | 숨김(근거·실험 삭제) |\n|---|---|---|---|\n");
			jobs.forEach((f, n) -> sb.append("| ").append(f).append(" | ").append(n[0] + n[1]).append(" | ")
					.append(n[0]).append(" | ").append(n[1]).append(" |\n"));
			sb.append("\n| 검사 | 건수 | 통과 | 실패 |\n|---|---|---|---|\n");
			checks.forEach((name, c) -> sb.append("| ").append(name).append(" | ").append(c.total).append(" | ")
					.append(c.total - c.failures.size()).append(" | ").append(c.failures.size()).append(" |\n"));
			checks.forEach((name, c) -> c.failures.forEach(f -> sb.append("\n- ").append(name).append(": ").append(f)));
			return sb.append('\n').toString();
		}
	}

	private record Job(long id, long ownerId, String feature) {
	}

	private final JdbcTemplate jdbc;
	private final AiJobService aiJobService;

	public AiOutputAudit(JdbcTemplate jdbc, AiJobService aiJobService) {
		this.jdbc = jdbc;
		this.aiJobService = aiJobService;
	}

	public Report run() {
		Map<String, int[]> jobs = new LinkedHashMap<>();
		Map<String, Check> checks = new LinkedHashMap<>();
		for (String name : List.of(FIELDS, OWNERSHIP, PROPOSAL, REEXPOSED)) {
			checks.put(name, new Check());
		}
		List<Job> rows = jdbc.query("SELECT id, owner_id, feature FROM ai_job WHERE status = 'SUCCEEDED'"
				+ " AND feature IN ('BRIEFING', 'EXPERIMENT', 'RETRO') ORDER BY id",
				(rs, i) -> new Job(rs.getLong(1), rs.getLong(2), rs.getString(3)));
		for (Job job : rows) {
			JobResponse shown = aiJobService.get(job.ownerId(), job.id());
			int[] count = jobs.computeIfAbsent(job.feature(), f -> new int[2]);
			if (!"SUCCEEDED".equals(shown.status()) || shown.result() == null) {
				count[1]++;
				continue;
			}
			count[0]++;
			audit(job, shown.result(), checks);
		}
		return new Report(jobs, checks);
	}

	private void audit(Job job, JsonNode r, Map<String, Check> checks) {
		String at = "job " + job.id() + " " + job.feature();
		List<String> missing = new ArrayList<>();
		List<String> evidenceIds = new ArrayList<>();
		switch (job.feature()) {
			case "BRIEFING" -> {
				need(r, "summary", missing);
				claims(r, missing, evidenceIds, false); // 근거가 없으면 BriefingValidator 가 빈 주장을 허용한다
			}
			case "RETRO" -> {
				need(r, "summary", missing);
				claims(r, missing, evidenceIds, true);
				JsonNode actions = r.path("nextActions");
				long usable = actions.isArray() ? actions.valueStream().filter(a -> !blank(a)).count() : 0;
				if (!actions.isArray() || usable != actions.size() || usable < 1 || usable > 3) {
					missing.add("nextActions");
				}
			}
			default -> proposals(job, r, missing, evidenceIds, checks.get(PROPOSAL));
		}
		need(r, "promptVersion", missing);
		Check fields = checks.get(FIELDS);
		fields.total++;
		if (!missing.isEmpty()) {
			fields.failures.add(at + " 빠짐 " + missing);
		}
		for (String id : evidenceIds) {
			checks.get(OWNERSHIP).total++;
			checks.get(REEXPOSED).total++;
			String state = evidenceState(id, job.ownerId());
			if ("OTHER_OWNER".equals(state) || "BAD_ID".equals(state)) {
				checks.get(OWNERSHIP).failures.add(at + " " + id + " " + state);
			} else if ("GONE".equals(state)) {
				checks.get(REEXPOSED).failures.add(at + " " + id);
			}
		}
	}

	private static void claims(JsonNode r, List<String> missing, List<String> evidenceIds, boolean required) {
		JsonNode claims = r.path("claims");
		if (!claims.isArray() || required && claims.isEmpty()) {
			missing.add("claims");
			return;
		}
		int i = 0;
		for (JsonNode c : claims) {
			need(c, "text", missing, "claims[" + i + "].text");
			JsonNode ids = c.path("evidenceIds");
			if (!ids.isArray() || ids.isEmpty()) {
				missing.add("claims[" + i + "].evidenceIds");
			}
			ids.forEach(id -> evidenceIds.add(id.asString()));
			i++;
		}
	}

	/**
	 * 목록이 없거나 1~2개가 아니어도 구조 검사 1건(실패)으로 세고, 있는 제안의 근거는 계속 검사한다.
	 * evidence 는 배열이어야 하지만 빈 배열은 허용한다: 근거·검토된 공고가 하나도 없으면 검사기(ExperimentValidator)가
	 * 빈 근거를 허용하고, 결과만으로는 입력에 근거가 있었는지 알 수 없다.
	 */
	private static void proposals(Job job, JsonNode r, List<String> missing, List<String> evidenceIds,
			Check proposal) {
		JsonNode list = r.path("proposals");
		List<String> problems = new ArrayList<>();
		if (!list.isArray()) {
			missing.add("proposals");
			problems.add("proposals 없음");
		} else if (list.isEmpty() || list.size() > 2) {
			missing.add("proposals(" + list.size() + ")");
			problems.add("제안 " + list.size() + "개");
		}
		int available = r.path("availableMinutes").asInt(-1);
		int sum = 0;
		int i = 0;
		for (JsonNode p : list.isArray() ? list : List.<JsonNode>of()) {
			String at = "proposals[" + i + "]";
			need(p, "task", missing, at + ".task");
			need(p, "reason", missing, at + ".reason");
			for (String key : List.of("expectedOutput", "criterion", "retroQuestion")) {
				if (blank(p.path(key))) {
					problems.add(at + "." + key);
				}
			}
			int minutes = p.path("budgetMinutes").asInt(0);
			if (minutes < 5) {
				problems.add(at + ".budgetMinutes=" + minutes);
			}
			sum += minutes;
			JsonNode evidence = p.path("evidence");
			if (!evidence.isArray()) {
				missing.add(at + ".evidence");
			}
			evidence.forEach(e -> evidenceIds.add(e.path("id").asString()));
			i++;
		}
		if (available < 0) {
			problems.add("availableMinutes 없음");
		} else if (sum > available) {
			problems.add("합 " + sum + "분 > " + available + "분");
		}
		proposal.total++;
		if (!problems.isEmpty()) {
			proposal.failures.add("job " + job.id() + " " + problems);
		}
	}

	/** OK·OTHER_OWNER·GONE·BAD_ID */
	String evidenceState(String id, long ownerId) {
		int dash = id == null ? -1 : id.indexOf('-');
		if (dash < 0) {
			return "BAD_ID";
		}
		long key;
		try {
			key = Long.parseLong(id.substring(dash + 1));
		} catch (NumberFormatException e) {
			return "BAD_ID";
		}
		String sql = switch (id.substring(0, dash)) {
			case "EXP" -> "SELECT user_id FROM experience WHERE id = ?";
			case "CHK" -> "SELECT user_id FROM checkin WHERE id = ?";
			case "RETRO" -> "SELECT e.owner_id FROM retrospective r JOIN experiment e ON e.id = r.experiment_id"
					+ " WHERE r.id = ?";
			case "REQ" -> "SELECT 0 FROM posting_requirement WHERE id = ? AND review_status IN ('APPROVED', 'EDITED')";
			default -> null;
		};
		if (sql == null) {
			return "BAD_ID";
		}
		List<Long> owner = jdbc.queryForList(sql, Long.class, key);
		if (owner.isEmpty()) {
			return "GONE";
		}
		return id.startsWith("REQ-") || owner.get(0) == ownerId ? "OK" : "OTHER_OWNER";
	}

	private static void need(JsonNode node, String key, List<String> missing) {
		need(node, key, missing, key);
	}

	private static void need(JsonNode node, String key, List<String> missing, String label) {
		if (blank(node.path(key))) {
			missing.add(label);
		}
	}

	private static boolean blank(JsonNode n) {
		return !n.isString() || n.asString().isBlank();
	}

}
