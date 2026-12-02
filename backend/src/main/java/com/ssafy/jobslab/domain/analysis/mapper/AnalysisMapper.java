package com.ssafy.jobslab.domain.analysis.mapper;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.EvidenceCheckinRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.EvidenceExperienceRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.EvidenceStateRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.ExperienceTagRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.JobRoleRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.PreferenceCheckinRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.RoleCompetencyRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.ScoreRow;
import com.ssafy.jobslab.domain.analysis.dto.AnalysisRows.SnapshotRow;
import com.ssafy.jobslab.domain.analysis.dto.SnapshotInsert;
import com.ssafy.jobslab.domain.analysis.service.AnalysisCalculator.RoleScore;

/** 2축 분석(ERD ④ analysis_*). 쿼리는 resources/mapper/analysis/AnalysisMapper.xml 에 있다. */
@Mapper
public interface AnalysisMapper {

	// ---- 계산 입력 ----

	List<JobRoleRow> findJobRoles();

	List<RoleCompetencyRow> findRoleCompetencies();

	String findExploreGoal(@Param("userId") long userId);

	List<ExperienceTagRow> findExperienceTags(@Param("userId") long userId, @Param("start") LocalDate start,
			@Param("end") LocalDate end);

	List<PreferenceCheckinRow> findPreferenceCheckins(@Param("userId") long userId, @Param("start") LocalDate start,
			@Param("end") LocalDate end);

	// ---- 저장 ----

	int insertSnapshot(SnapshotInsert snapshot);

	int insertScores(@Param("snapshotId") long snapshotId, @Param("scores") List<RoleScore> scores);

	/** revisions: 경험 id → 계산할 때 읽은 revision. */
	int insertExperienceEvidence(@Param("snapshotId") long snapshotId, @Param("revisions") Map<Long, Integer> revisions);

	int insertCheckinEvidence(@Param("snapshotId") long snapshotId, @Param("checkinIds") List<Long> checkinIds);

	// ---- 조회 (항상 user_id 로 본인 것만) ----

	Optional<SnapshotRow> findSnapshot(@Param("id") long id, @Param("userId") long userId);

	Optional<SnapshotRow> findLatestSnapshot(@Param("userId") long userId);

	List<SnapshotRow> findSnapshots(@Param("userId") long userId, @Param("offset") int offset,
			@Param("size") int size);

	long countSnapshots(@Param("userId") long userId);

	List<ScoreRow> findScores(@Param("snapshotIds") List<Long> snapshotIds);

	List<EvidenceStateRow> findEvidenceStates(@Param("snapshotIds") List<Long> snapshotIds);

	List<EvidenceExperienceRow> findEvidenceExperiences(@Param("snapshotId") long snapshotId,
			@Param("jobRoleId") long jobRoleId);

	List<EvidenceCheckinRow> findEvidenceCheckins(@Param("snapshotId") long snapshotId,
			@Param("jobRoleId") long jobRoleId);

}
