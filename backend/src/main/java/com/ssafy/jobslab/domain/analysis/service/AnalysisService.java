package com.ssafy.jobslab.domain.analysis.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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

		List<Item> items = new ArrayList<>();
		Map<Long, List<EvidenceExperienceRow>> byExperience = analysisMapper.findEvidenceExperiences(id, jobRoleId)
				.stream().collect(Collectors.groupingBy(EvidenceExperienceRow::experienceId, LinkedHashMap::new,
						Collectors.toList()));
		byExperience.forEach((experienceId, rows) -> {
			EvidenceExperienceRow first = rows.getFirst();
			List<CompetencyLevel> competencies = rows.stream()
					.map(r -> new CompetencyLevel(r.competencyId(), r.competencyName(), r.level())).toList();
			items.add(new Item("EXPERIENCE", experienceId, experienceId, first.doneDate(), first.task(), competencies,
					null, null, null));
		});
		for (EvidenceCheckinRow c : analysisMapper.findEvidenceCheckins(id, jobRoleId)) {
			items.add(new Item("CHECKIN", c.checkinId(), c.experienceId(), c.doneDate(), c.task(), List.of(),
					c.reason(), c.immersion(), c.retryIntent()));
		}
		items.sort((a, b) -> a.doneDate().compareTo(b.doneDate()));
		return new EvidenceResponse(id, jobRoleId, score.jobRoleName(), items, nextQuestions(score));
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
			case "PREFERENCE_DAYS_LT_2" -> List.of(role + " 작업을 한 날 체크인에서 다시 하고 싶은지 답하면 선호 점수를 볼 수 있어요. (다른 날 2일 이상)");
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
