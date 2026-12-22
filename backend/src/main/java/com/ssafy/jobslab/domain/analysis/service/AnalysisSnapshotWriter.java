package com.ssafy.jobslab.domain.analysis.service;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.ExperienceTagRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.JobRoleRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.PreferenceCheckinRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.RoleCompetencyRow;
import com.ssafy.jobslab.domain.analysis.dto.SnapshotInsert;
import com.ssafy.jobslab.domain.analysis.mapper.AnalysisMapper;
import com.ssafy.jobslab.domain.analysis.service.AnalysisCalculator.RoleScore;

/** 입력을 읽어 공식 f1 로 계산하고 스냅샷·점수·근거를 한 트랜잭션으로 저장한다. */
@Component
public class AnalysisSnapshotWriter {

	public static final String DICTIONARY_VERSION = "v1";

	private final AnalysisMapper analysisMapper;
	private final AnalysisInputLock inputLock;

	public AnalysisSnapshotWriter(AnalysisMapper analysisMapper, AnalysisInputLock inputLock) {
		this.analysisMapper = analysisMapper;
		this.inputLock = inputLock;
	}

	@Transactional
	public long create(long userId, LocalDate start, LocalDate end) {
		inputLock.lock(userId);
		List<JobRoleRow> roles = analysisMapper.findJobRoles();
		Map<Long, List<Long>> coreByRole = new HashMap<>();
		for (RoleCompetencyRow rc : analysisMapper.findRoleCompetencies()) {
			coreByRole.computeIfAbsent(rc.jobRoleId(), id -> new ArrayList<>()).add(rc.competencyId());
		}
		List<ExperienceTagRow> tags = analysisMapper.findExperienceTags(userId, start, end);
		List<PreferenceCheckinRow> checkins = analysisMapper.findPreferenceCheckins(userId, start, end);

		List<RoleScore> scores = new ArrayList<>();
		TreeSet<Long> experienceIds = new TreeSet<>();
		TreeSet<Long> checkinIds = new TreeSet<>();
		for (JobRoleRow role : roles) {
			RoleScore score = AnalysisCalculator.score(role.id(), coreByRole.getOrDefault(role.id(), List.of()), tags,
					checkins);
			scores.add(score);
			experienceIds.addAll(score.experienceIds());
			checkinIds.addAll(score.checkinIds());
		}

		// 입력 판(revision): 근거 경험 revision 합 + 근거 체크아웃 수. 같은 입력이면 같은 값이다.
		Map<Long, Integer> revisionById = new HashMap<>();
		tags.forEach(t -> revisionById.put(t.experienceId(), t.revision()));
		int inputRevision = experienceIds.stream().mapToInt(id -> revisionById.getOrDefault(id, 1)).sum()
				+ checkinIds.size();

		SnapshotInsert snapshot = new SnapshotInsert(userId, start, end, analysisMapper.findExploreGoal(userId),
				inputRevision, AnalysisCalculator.FORMULA_VERSION, DICTIONARY_VERSION);
		analysisMapper.insertSnapshot(snapshot);
		long snapshotId = snapshot.getId();
		if (!scores.isEmpty()) {
			analysisMapper.insertScores(snapshotId, scores);
		}
		if (!experienceIds.isEmpty()) {
			// 계산에 쓴 revision 을 그대로 저장한다 (DB 를 다시 읽으면 그사이 고친 값이 들어갈 수 있다).
			Map<Long, Integer> usedRevisions = new LinkedHashMap<>();
			experienceIds.forEach(id -> usedRevisions.put(id, revisionById.getOrDefault(id, 1)));
			analysisMapper.insertExperienceEvidence(snapshotId, usedRevisions);
		}
		if (!checkinIds.isEmpty()) {
			analysisMapper.insertCheckinEvidence(snapshotId, List.copyOf(checkinIds));
		}
		return snapshotId;
	}

}
