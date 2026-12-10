package com.ssafy.jobslab.domain.experiment.mapper;

import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ExperimentInsert;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ExperimentRow;
import com.ssafy.jobslab.domain.experiment.dto.ExperimentDtos.ProposalRow;

/** 실험 제안·실험 (ERD ⑤ experiment_proposal·experiment·retrospective). 쿼리는 resources/mapper/experiment 에 있다. */
@Mapper
public interface ExperimentMapper {

	/** 작업 하나의 제안. id 순서 = ai_result 본문 proposals 순서. */
	List<ProposalRow> findProposalsByJob(long aiJobId);

	Optional<ProposalRow> findProposal(long id);

	void insertExperiment(ExperimentInsert experiment);

	Optional<Long> findExperimentIdByProposal(long proposalId);

	Optional<ExperimentRow> findExperiment(long id);

	List<ExperimentRow> findExperiments(@Param("ownerId") long ownerId, @Param("status") String status,
			@Param("offset") int offset, @Param("limit") int limit);

	long countExperiments(@Param("ownerId") long ownerId, @Param("status") String status);

	/** PLANNED 일 때만 바꾼다. 바꾼 행 수. */
	int updatePlan(@Param("id") long id, @Param("task") String task, @Param("budgetMinutes") int budgetMinutes,
			@Param("expectedOutput") String expectedOutput, @Param("criterion") String criterion);

	/** PLANNED → IN_PROGRESS. 바꾼 행 수. */
	int start(@Param("id") long id, @Param("beforeSnapshotId") long beforeSnapshotId);

	/** IN_PROGRESS → STOPPED. 바꾼 행 수. */
	int stop(@Param("id") long id, @Param("stopReason") String stopReason);

	/** IN_PROGRESS → COMPLETED. 바꾼 행 수. 행을 잠가 같은 실험의 동시 회고 저장을 줄 세운다. */
	int complete(long id);

	void setAfterSnapshot(@Param("id") long id, @Param("afterSnapshotId") long afterSnapshotId);

	void insertRetrospective(@Param("experimentId") long experimentId, @Param("actual") String actual,
			@Param("outputLink") String outputLink, @Param("outputLinks") String outputLinks,
			@Param("difficulty") String difficulty,
			@Param("retryIntent") Integer retryIntent);

	long countPostsByExperiment(long experimentId);

	void deleteRetrospective(long experimentId);

	void deleteExperiment(long id);

	boolean existsJobRole(long jobRoleId);

}
