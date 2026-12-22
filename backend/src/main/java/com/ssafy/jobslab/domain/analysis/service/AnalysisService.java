package com.ssafy.jobslab.domain.analysis.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisCreateRequest;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisResponse.ScoreResponse;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.EvidenceCheckinRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.EvidenceExperienceRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.EvidenceStateRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.ScoreRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.SnapshotRow;
import com.ssafy.jobslab.domain.analysis.dto.CompareResponse;
import com.ssafy.jobslab.domain.analysis.dto.CompareResponse.Change;
import com.ssafy.jobslab.domain.analysis.dto.CompareResponse.NewEvidence;
import com.ssafy.jobslab.domain.analysis.dto.CompareResponse.Role;
import com.ssafy.jobslab.domain.analysis.dto.CompareResponse.Snapshot;
import com.ssafy.jobslab.domain.analysis.dto.EvidenceResponse;
import com.ssafy.jobslab.domain.analysis.dto.EvidenceResponse.CompetencyLevel;
import com.ssafy.jobslab.domain.analysis.dto.EvidenceResponse.Item;
import com.ssafy.jobslab.domain.analysis.mapper.AnalysisMapper;
import com.ssafy.jobslab.global.dto.PageResponse;
import com.ssafy.jobslab.global.error.ApiException;

/** API 명세 2.5 2축 분석 (F1305·JL07). */
@Service
public class AnalysisService {

	static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");
	static final int MAX_PERIOD_DAYS = 366;
	static final int DEFAULT_PERIOD_DAYS = 14;
	static final int MAX_PAGE_SIZE = 50;

	private final AnalysisMapper analysisMapper;
	private final AnalysisSnapshotWriter snapshotWriter;
	private final IdempotencyStore idempotencyStore;

	public AnalysisService(AnalysisMapper analysisMapper, AnalysisSnapshotWriter snapshotWriter,
			IdempotencyStore idempotencyStore) {
		this.analysisMapper = analysisMapper;
		this.snapshotWriter = snapshotWriter;
		this.idempotencyStore = idempotencyStore;
	}

	public AnalysisResponse create(long userId, AnalysisCreateRequest request, String idempotencyKey) {
		LocalDate start = request.periodStart();
		LocalDate end = request.periodEnd();
		validatePeriod(start, end);
		long snapshotId;
		if (idempotencyKey == null || idempotencyKey.isBlank()) {
			snapshotId = snapshotWriter.create(userId, start, end);
		} else {
			snapshotId = idempotencyStore.getOrCreate(userId, idempotencyKey.strip(), start + "~" + end,
					() -> snapshotWriter.create(userId, start, end));
		}
		return getAnalysis(userId, snapshotId);
	}

	/**
	 * 실험 시작·회고 때 서버가 만드는 분석 (JL09). 기간은 start ~ 오늘이고, 최대 기간을 넘으면 앞을 자른다.
	 * start 가 없으면 최신 분석의 시작일, 분석도 없으면 최근 14일.
	 */
	public long createUntilToday(long userId, LocalDate start) {
		LocalDate today = LocalDate.now(SEOUL);
		LocalDate from = start != null ? start
				: analysisMapper.findLatestSnapshot(userId).map(SnapshotRow::periodStart)
						.orElse(today.minusDays(DEFAULT_PERIOD_DAYS - 1));
		LocalDate earliest = today.minusDays(MAX_PERIOD_DAYS - 1);
		if (from.isBefore(earliest)) from = earliest;
		if (from.isAfter(today)) from = today;
		return snapshotWriter.create(userId, from, today);
	}

	public AnalysisResponse getAnalysis(long userId, long id) {
		SnapshotRow snapshot = analysisMapper.findSnapshot(id, userId).orElseThrow(AnalysisService::analysisNotFound);
		return toResponses(List.of(snapshot)).getFirst();
	}

	public AnalysisResponse getLatest(long userId) {
		SnapshotRow snapshot = analysisMapper.findLatestSnapshot(userId)
				.orElseThrow(AnalysisService::analysisNotFound);
		return toResponses(List.of(snapshot)).getFirst();
	}

	public PageResponse<AnalysisResponse> getHistory(long userId, int page, int size) {
		if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PAGE",
					"page 는 0 이상, size 는 1~" + MAX_PAGE_SIZE + " 사이로 주세요.");
		}
		List<SnapshotRow> rows = analysisMapper.findSnapshots(userId, page * size, size);
		long total = analysisMapper.countSnapshots(userId);
		return new PageResponse<>(toResponses(rows), page, size, total);
	}

	public EvidenceResponse getEvidence(long userId, long id, long jobRoleId) {
		AnalysisResponse analysis = getAnalysis(userId, id);
		ScoreResponse score = analysis.scores().stream().filter(s -> s.jobRoleId() == jobRoleId).findFirst()
				.orElseThrow(() -> ApiException.notFound("JOB_ROLE_NOT_FOUND", "이 분석에 없는 직무예요."));
		return new EvidenceResponse(id, jobRoleId, score.jobRoleName(), evidenceItems(id, jobRoleId),
				nextQuestions(score));
	}

	/**
	 * 두 분석 비교 (JL10 축소판). 둘 다 본인 것이어야 한다(아니면 404). 순서는 요청 그대로 before → after 로 본다.
	 * 새 근거 = after 에서 그 직무의 근거인데 before 에서는 그 직무의 근거가 아니었던 것.
	 * 근거 행에는 직무가 없다. 두 분석에 같은 revision 으로 저장된 기록은 두 시점의 태그가 같으므로 어느 직무에서도
	 * 새 근거가 아니다. before 에 없었거나 두 분석 사이에 고쳐진(revision 이 다름) 기록만 새 근거로 본다.
	 * after 직무 소속은 지금 태그로 읽으므로, after 뒤에 고쳐진(지금 revision 이 다름) 기록은 소속을 믿을 수 없어 뺀다.
	 * 이때 after.status 는 STALE 이다.
	 */
	public CompareResponse compare(long userId, long beforeId, long afterId) {
		AnalysisResponse before = getAnalysis(userId, beforeId);
		AnalysisResponse after = getAnalysis(userId, afterId);
		Map<Long, ScoreResponse> beforeScores = byRole(before.scores());
		Map<Long, ScoreResponse> afterScores = byRole(after.scores());
		Set<Long> roleIds = new TreeSet<>(beforeScores.keySet());
		roleIds.addAll(afterScores.keySet());

		Map<String, Integer> beforeRevisions = new HashMap<>();
		Set<String> sameInBoth = new HashSet<>();
		Set<String> changedAfter = new HashSet<>(); // after 뒤에 고쳐져 지금 태그가 after 시점과 다를 수 있는 기록
		List<EvidenceStateRow> states = analysisMapper.findEvidenceStates(List.of(beforeId, afterId));
		states.stream().filter(e -> e.snapshotId() == beforeId)
				.forEach(e -> beforeRevisions.put(e.sourceType() + ":" + e.sourceId(), e.sourceRevision()));
		states.stream().filter(e -> e.snapshotId() == afterId).forEach(e -> {
			String key = e.sourceType() + ":" + e.sourceId();
			if (Integer.valueOf(e.sourceRevision()).equals(beforeRevisions.get(key))) {
				sameInBoth.add(key);
			}
			if (e.currentRevision() != null && e.currentRevision() != e.sourceRevision()) {
				changedAfter.add(key);
			}
		});

		List<Role> roles = new ArrayList<>();
		List<NewEvidence> newEvidence = new ArrayList<>();
		for (long roleId : roleIds) {
			ScoreResponse b = beforeScores.get(roleId);
			ScoreResponse a = afterScores.get(roleId);
			roles.add(new Role(roleId, (a != null ? a : b).jobRoleName(),
					new Change<>(b == null ? null : b.experienceScore(), a == null ? null : a.experienceScore()),
					new Change<>(b == null ? null : b.preferenceScore(), a == null ? null : a.preferenceScore()),
					new Change<>(b == null ? null : b.quadrant(), a == null ? null : a.quadrant()),
					new Change<>(b == null ? null : b.holdReason(), a == null ? null : a.holdReason())));
			if (a == null) {
				continue;
			}
			for (Item i : evidenceItems(afterId, roleId)) {
				String key = i.sourceType() + ":" + i.sourceId();
				if (!sameInBoth.contains(key) && !changedAfter.contains(key)) {
					newEvidence.add(new NewEvidence(i.sourceType(), i.sourceId(), roleId, i.experienceId(), null,
							i.title(), i.doneDate()));
				}
			}
		}
		newEvidence.sort((x, y) -> y.date().compareTo(x.date())); // 최근 것부터
		return new CompareResponse(snapshot(before), snapshot(after), roles, newEvidence);
	}

	private static Map<Long, ScoreResponse> byRole(List<ScoreResponse> scores) {
		Map<Long, ScoreResponse> map = new TreeMap<>();
		scores.forEach(s -> map.put(s.jobRoleId(), s));
		return map;
	}

	private static Snapshot snapshot(AnalysisResponse a) {
		return new Snapshot(a.id(), a.status(), a.periodStart(), a.periodEnd(), a.createdAt());
	}

	/** 분석 하나에서 한 직무의 근거. 지워진 원본은 JOIN 에서 빠진다. 날짜순. */
	private List<Item> evidenceItems(long snapshotId, long jobRoleId) {
		List<Item> items = new ArrayList<>();
		Map<Long, List<EvidenceExperienceRow>> byExperience = analysisMapper
				.findEvidenceExperiences(snapshotId, jobRoleId).stream()
				.collect(Collectors.groupingBy(EvidenceExperienceRow::experienceId, LinkedHashMap::new,
						Collectors.toList()));
		byExperience.forEach((experienceId, rows) -> {
			EvidenceExperienceRow first = rows.getFirst();
			List<CompetencyLevel> competencies = rows.stream()
					.map(r -> new CompetencyLevel(r.competencyId(), r.competencyName(), r.level())).toList();
			items.add(new Item("EXPERIENCE", experienceId, experienceId, first.doneDate(), first.task(), competencies,
					null, null, null));
		});
		for (EvidenceCheckinRow c : analysisMapper.findEvidenceCheckins(snapshotId, jobRoleId)) {
			items.add(new Item("CHECKIN", c.checkinId(), c.experienceId(), c.doneDate(), c.task(), List.of(),
					c.reason(), c.immersion(), c.retryIntent()));
		}
		items.sort((a, b) -> a.doneDate().compareTo(b.doneDate()));
		return items;
	}

	/** 보류 이유에 맞춰 다음에 남길 기록을 묻는다. 규칙 기반이며 AI 질문(W2)으로 바뀔 수 있다. */
	static List<String> nextQuestions(ScoreResponse score) {
		String role = score.jobRoleName();
		if (score.holdReason() == null) {
			return List.of();
		}
		return switch (score.holdReason()) {
			case "NO_EVIDENCE" -> List.of(role + " 핵심 역량을 써 본 경험이 있나요? 경험을 기록하고 역량 태그를 달아 보세요.");
			case "EXPERIENCE_COUNT_LT_2" -> List.of(role + " 핵심 역량을 쓴 경험을 1건 더 기록하면 경험 점수를 볼 수 있어요.");
			case "PREFERENCE_DAYS_LT_2" -> List.of(role + " 작업을 한 날 체크아웃에서 다시 하고 싶은지 답하면 선호 점수를 볼 수 있어요. (다른 날 2일 이상)");
			default -> List.of();
		};
	}

	private List<AnalysisResponse> toResponses(List<SnapshotRow> snapshots) {
		if (snapshots.isEmpty()) {
			return List.of();
		}
		List<Long> ids = snapshots.stream().map(SnapshotRow::id).toList();
		Map<Long, List<ScoreResponse>> scores = analysisMapper.findScores(ids).stream()
				.collect(Collectors.groupingBy(ScoreRow::snapshotId,
						Collectors.mapping(AnalysisService::toScore, Collectors.toList())));
		Map<Long, List<EvidenceStateRow>> states = analysisMapper.findEvidenceStates(ids).stream()
				.collect(Collectors.groupingBy(EvidenceStateRow::snapshotId));
		return snapshots.stream()
				.map(s -> new AnalysisResponse(s.id(), combineStatus(s.status(), status(states.getOrDefault(s.id(), List.of()))),
						s.periodStart(), s.periodEnd(), s.exploreGoal(), s.formulaVersion(), s.dictionaryVersion(),
						s.createdAt(), scores.getOrDefault(s.id(), List.of())))
				.toList();
	}

	private static String combineStatus(String stored, String evidence) {
		if ("INVALIDATED".equals(stored) || "INVALIDATED".equals(evidence)) return "INVALIDATED";
		if ("STALE".equals(stored) || "STALE".equals(evidence)) return "STALE";
		return "CURRENT";
	}

	/** 통합명세서 16.3: 근거 원본이 지워졌으면 INVALIDATED, 고쳐졌으면(revision 증가) STALE. */
	static String status(List<EvidenceStateRow> evidences) {
		boolean stale = false;
		for (EvidenceStateRow e : evidences) {
			if (e.currentRevision() == null) {
				return "INVALIDATED";
			}
			if (e.currentRevision() != e.sourceRevision()) {
				stale = true;
			}
		}
		return stale ? "STALE" : "CURRENT";
	}

	private static ScoreResponse toScore(ScoreRow r) {
		return new ScoreResponse(r.jobRoleId(), r.jobRoleName(), round(r.experienceScore()),
				round(r.preferenceScore()), r.evidenceCount(), r.preferenceDays(), r.quadrant(), r.holdReason());
	}

	/** 화면 표시용으로 소수 첫째 자리까지. 저장은 소수 넷째 자리까지 한다. */
	private static Double round(BigDecimal value) {
		return value == null ? null : value.setScale(1, RoundingMode.HALF_UP).doubleValue();
	}

	private static void validatePeriod(LocalDate start, LocalDate end) {
		LocalDate today = LocalDate.now(SEOUL);
		if (start.isAfter(end)) {
			throw invalidPeriod("시작일이 종료일보다 늦어요.");
		}
		if (end.isAfter(today)) {
			throw invalidPeriod("종료일은 오늘(" + today + ")까지만 고를 수 있어요.");
		}
		if (ChronoUnit.DAYS.between(start, end) + 1 > MAX_PERIOD_DAYS) {
			throw invalidPeriod("기간은 최대 " + MAX_PERIOD_DAYS + "일이에요.");
		}
	}

	private static ApiException invalidPeriod(String message) {
		return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_PERIOD", message);
	}

	private static ApiException analysisNotFound() {
		return ApiException.notFound("ANALYSIS_NOT_FOUND", "분석 결과가 없어요.");
	}

}
