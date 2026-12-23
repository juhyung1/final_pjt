package com.ssafy.jobslab.domain.ai.mapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;

import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.AssistantHistoryRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.CompetencyRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ExtractPostingRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.HelperCompetencyRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.HelperExperienceRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.HelperPostingRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.SkillAliasRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.JobRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.PastExperimentRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.PostingQuoteRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ProfileRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.ProposalInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.RequirementInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.RetroExperimentRow;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.SkillInsert;
import com.ssafy.jobslab.domain.ai.dto.AiJobDtos.SkillTagExperienceRow;

/** AI 작업(ERD ④ ai_job·ai_result·ai_call_log, 실험 제안 저장). 쿼리는 resources/mapper/ai/AiJobMapper.xml 에 있다. */
@Mapper
public interface AiJobMapper {

	void insertJob(JobInsert job);

	Optional<JobRow> findJob(long id);

	/** 내 분석(snapshotId)의 BRIEFING 작업 중 가장 최근(id 가 큰) 것의 id. 없으면 비어 있다. */
	Optional<Long> findLatestBriefingJobId(@Param("ownerId") long ownerId, @Param("snapshotId") long snapshotId);

	/** 내 완료한 챗봇 작업(검증된 결과만)을 id 가 큰 순서로 결과와 함께 읽는다. beforeId·afterId 는 null 이면 거르지 않는다. */
	List<AssistantHistoryRow> findAssistantHistory(@Param("ownerId") long ownerId, @Param("beforeId") Long beforeId,
			@Param("afterId") Long afterId, @Param("limit") int limit);

	/** findAssistantHistory 와 같은 조건의 작업 중 id 가 maxId 이하인 것이 있는지. */
	boolean existsAssistantHistoryUpTo(@Param("ownerId") long ownerId, @Param("maxId") long maxId);

	/** 상태와 상관없이 내 챗봇 작업 중 가장 큰 id. 없으면 비어 있다. */
	Optional<Long> findLatestAssistantJobId(long ownerId);

	Optional<JobRow> findJobByKey(String idempotencyKey);

	Optional<JobRow> findJobByKeyForUpdate(String idempotencyKey);

	Long lockPosting(long postingId);

	Long findActiveExtractForUpdate(long postingId);

	Long findLatestExtractForUpdate(long postingId);

	/** 같은 사용자의 작업 생성을 한 줄로 세운다 (하루 한도 확인과 INSERT 사이에 다른 요청이 끼지 않게). */
	Long lockUser(long userId);

	/** 운영자(ADMIN)인지. 운영자는 하루 한도를 받지 않는다. 로그인 정보가 아니라 지금 DB 의 역할을 본다. */
	boolean isAdmin(long userId);

	/** 로그인 아이디. 이메일 모양(@)인데 인증하지 않았으면 null. */
	String findVerifiedLoginId(long userId);

	/** 하루 한도에 세는 작업 수. exemptCodes 로 끝난 FAILED 작업은 뺀다(AiJobMapper.xml 의 countJobsSince 주석). */
	long countJobsSince(@Param("ownerId") long ownerId, @Param("since") LocalDateTime since,
			@Param("exemptCodes") List<String> exemptCodes);

	/** 만든 지 withinSeconds 가 지나지 않은, 이 사용자의 RUNNING 작업 수. 같은 기능을 겹쳐 부르지 않게 한다. */
	long countRunningJobs(@Param("ownerId") long ownerId, @Param("feature") String feature,
			@Param("withinSeconds") int withinSeconds);

	/** 상태가 from 일 때만 to 로 바꾼다. 바꾼 행 수(0 이면 다른 스레드가 먼저 바꿨다). */
	int changeStatus(@Param("id") long id, @Param("from") String from, @Param("to") String to);

	/** 지금 가장 큰 작업 id(없으면 0). 시작 때 정리의 기준이다. id 는 늘기만 해서 시계·시간대와 상관없이 그 뒤에 만든 작업을 가린다. */
	long findMaxJobId();

	/** 상태가 status 이고 id 가 maxId 이하인 작업 id. 시작 때 정리가 이전 프로세스에서 남은 작업을 찾는다. */
	List<Long> findJobIdsByStatusUpTo(@Param("status") String status, @Param("maxId") long maxId);

	void updateInput(@Param("id") long id, @Param("inputHash") String inputHash,
			@Param("promptVersion") String promptVersion, @Param("model") String model);

	/** 같은 사람·같은 입력으로 이미 성공한 결과. 있으면 모델을 다시 부르지 않는다. */
	Optional<String> findCachedBody(@Param("ownerId") long ownerId, @Param("feature") String feature,
			@Param("inputHash") String inputHash, @Param("excludeJobId") long excludeJobId);

	void insertResult(@Param("jobId") long jobId, @Param("body") String body, @Param("validated") boolean validated);

	Optional<String> findResultBody(long jobId);

	/** 자소서 작업이 실행 전에 둔 입력(validated=false)을 성공한 결과로 바꾼다. */
	void updateResult(@Param("jobId") long jobId, @Param("body") String body, @Param("validated") boolean validated);

	/** 기술 id 마다 별칭. 첨삭에서 사용자의 글에 요구 기술이 있는지 찾을 때 쓴다. */
	List<SkillAliasRow> findSkillAliases(@Param("skillIds") List<Long> skillIds);

	void insertCallLog(@Param("jobId") long jobId, @Param("tokenUsage") Integer tokenUsage,
			@Param("latencyMs") Integer latencyMs, @Param("validationError") String validationError);

	/** 마지막 호출 기록의 실패 코드. FAILED 응답의 error.code 로 쓴다. */
	Optional<String> findLastError(long jobId);

	/** FAILED 작업이 서버·연결 오류로만 끝나 하루 한도에서 빠져 있으면 true. countJobsSince 와 같은 조건이다. */
	boolean isQuotaExemptFailure(@Param("jobId") long jobId, @Param("exemptCodes") List<String> exemptCodes);

	Optional<ProfileRow> findProfile(long userId);

	/**
	 * 회고 코칭용 내 실험. id 또는 afterSnapshotId 중 하나로 찾는다 (작업에는 실험 칸이 없어 회고 때 만든 분석 id 로 찾는다).
	 */
	Optional<RetroExperimentRow> findRetroExperiment(@Param("userId") long userId, @Param("id") Long id,
			@Param("afterSnapshotId") Long afterSnapshotId);

	List<PastExperimentRow> findRecentExperiments(@Param("userId") long userId, @Param("jobRoleId") long jobRoleId,
			@Param("limit") int limit);

	void insertProposal(ProposalInsert proposal);

	List<PostingQuoteRow> findReviewedQuotes(@Param("jobRoleId") long jobRoleId, @Param("limit") int limit);

	// ---- 공고 추출 (EXTRACT, JL05) ----

	Optional<ExtractPostingRow> findPostingForExtract(long postingId);

	List<CompetencyRow> findCompetencies();

	/** 이름이나 별칭이 같은(대소문자 무시) 기술. */
	Optional<Long> findSkillIdByName(String name);

	/** 기술이 속한 역량 id. extract-v6 후처리가 허용 목록 이름의 역량을 정할 때 쓴다. */
	Optional<Long> findSkillCompetencyId(long skillId);

	/** 이름이 같은 기술을 잠금 읽기로 찾는다. 동시에 만든 다른 트랜잭션의 커밋된 행도 보인다. */
	Optional<Long> findSkillIdByNameForUpdate(String name);

	void insertSkill(SkillInsert skill);

	/** 다시 추출할 때 검수 전 AI 추출만 지운다. 검수한 것·사람이 넣은 것은 남긴다. */
	int deletePendingAiRequirements(long postingId);

	/** 같은 공고에 검수했거나 사람이 넣은 같은 요구(같은 기술, 기술 없으면 같은 역량)가 있는지. */
	boolean existsSettledRequirement(@Param("postingId") long postingId, @Param("competencyId") Long competencyId,
			@Param("skillId") Long skillId);

	void insertRequirement(RequirementInsert requirement);

	// ---- 공고 도우미 (POSTING_HELPER, S-20) ----

	/** 본문 없이 공고 기본 칸만. */
	Optional<HelperPostingRow> findPostingForHelper(long postingId);

	/** 내 경험 최근순. 다른 사람 것은 읽지 않는다. */
	List<HelperExperienceRow> findRecentExperiencesForHelper(@Param("userId") long userId, @Param("limit") int limit);

	/** 자소서가 고른 경험(내 것만)을 최근순으로. experienceIds 는 비어 있지 않아야 한다. */
	List<HelperExperienceRow> findSelectedExperiencesForHelper(@Param("userId") long userId,
			@Param("experienceIds") List<Long> experienceIds, @Param("limit") int limit);

	/** 이 경험들에 태그된 역량 id(중복 없이). 자소서가 고른 경험만 역량 근거로 셀 때 쓴다. experienceIds 는 비어 있지 않아야 한다. */
	List<Long> findCompetencyIdsOfExperiences(@Param("experienceIds") List<Long> experienceIds);

	List<HelperCompetencyRow> findExperienceCompetencyNames(@Param("experienceIds") List<Long> experienceIds);

	// ---- 역량 추천 (SKILL_TAG, B1) ----

	/** 내 경험의 종류·내용·판 번호. 남의 경험이거나 없으면 비어 있다. */
	Optional<SkillTagExperienceRow> findExperienceForSkillTag(@Param("userId") long userId,
			@Param("experienceId") long experienceId);

	/** 경험 행을 잠그고 판 번호를 돌려준다. 지워졌으면 null (ExperienceService.delete 와 같은 행 잠금). */
	Integer lockExperienceRevision(long experienceId);

	/** 작업을 만드는 트랜잭션에서 내 경험 행을 잠근다. 남의 것이거나 없으면 null. */
	Long lockOwnedExperience(@Param("userId") long userId, @Param("experienceId") long experienceId);

	void insertSkillTagSuggestion(@Param("experienceId") long experienceId, @Param("jobId") long jobId,
			@Param("competencyId") long competencyId, @Param("revision") int revision, @Param("rank") int rank,
			@Param("level") int level, @Param("reason") String reason);

}
