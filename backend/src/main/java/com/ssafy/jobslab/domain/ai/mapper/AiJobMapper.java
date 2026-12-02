package com.ssafy.jobslab.domain.ai.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.PastExperimentRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.PostingQuoteRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ProfileRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ProposalInsert;

/** AI 작업(ERD ④ ai_job·ai_result·ai_call_log, 실험 제안 저장). 쿼리는 resources/mapper/ai/AiJobMapper.xml 에 있다. */
@Mapper
public interface AiJobMapper {

	void insertJob(JobInsert job);

	Optional<JobRow> findJob(long id);

	Optional<JobRow> findJobByKey(String idempotencyKey);

	/** 같은 사용자의 작업 생성을 한 줄로 세운다 (하루 한도 확인과 INSERT 사이에 다른 요청이 끼지 않게). */
	Long lockUser(long userId);

	long countJobsSince(@Param("ownerId") long ownerId, @Param("since") LocalDateTime since);

	/** 상태가 from 일 때만 to 로 바꾼다. 바꾼 행 수(0 이면 다른 스레드가 먼저 바꿨다). */
	int changeStatus(@Param("id") long id, @Param("from") String from, @Param("to") String to);

	void updateInput(@Param("id") long id, @Param("inputHash") String inputHash,
			@Param("promptVersion") String promptVersion, @Param("model") String model);

	/** 같은 사람·같은 입력으로 이미 성공한 결과. 있으면 모델을 다시 부르지 않는다. */
	Optional<String> findCachedBody(@Param("ownerId") long ownerId, @Param("feature") String feature,
			@Param("inputHash") String inputHash, @Param("excludeJobId") long excludeJobId);

	void insertResult(@Param("jobId") long jobId, @Param("body") String body, @Param("validated") boolean validated);

	Optional<String> findResultBody(long jobId);

	void insertCallLog(@Param("jobId") long jobId, @Param("tokenUsage") Integer tokenUsage,
			@Param("latencyMs") Integer latencyMs, @Param("validationError") String validationError);

	/** 마지막 호출 기록의 실패 코드. FAILED 응답의 error.code 로 쓴다. */
	Optional<String> findLastError(long jobId);

	Optional<ProfileRow> findProfile(long userId);

	List<PastExperimentRow> findRecentExperiments(@Param("userId") long userId, @Param("jobRoleId") long jobRoleId,
			@Param("limit") int limit);

	void insertProposal(ProposalInsert proposal);

	List<PostingQuoteRow> findReviewedQuotes(@Param("jobRoleId") long jobRoleId, @Param("limit") int limit);

}
