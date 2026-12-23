package com.ssafy.jobslab.domain.ai.dto;

import java.time.LocalDateTime;

import jakarta.validation.constraints.NotBlank;
import tools.jackson.databind.JsonNode;

/** API 명세 2.6 AI 작업의 요청·응답과 DB 행. */
public final class AiJobDtos {

	private AiJobDtos() {
	}

	/**
	 * feature 는 BRIEFING(snapshotId)·EXPERIMENT(snapshotId?·jobRoleId)·RETRO(experimentId)·POSTING_HELPER(postingId)·
	 * COVER_DRAFT(postingId·questions·experienceIds?)·COVER_REVIEW(postingId·questions, 문항마다 text, experienceIds?)·
	 * SKILL_TAG(experienceId, 또는 저장 전 글이면 experienceText·experienceType)·JOB_COMPARE(jobRoleIds: 서로 다른 직무 id 두 개)·ASSISTANT(question·contextAfterId?)를 받는다.
	 * contextAfterId 는 지금 대화의 시작점이다. 이 번호보다 뒤의 본인 챗봇 질문에서만 조건을 이어받고, 없으면 이어받지 않는다.
	 * experienceIds 는 자소서에서 쓸 경험 id(선택)이고 다른 feature 는 무시한다.
	 */
	public record CreateRequest(@NotBlank String feature, Long snapshotId, Long jobRoleId, Long experimentId,
			Long postingId, java.util.List<CoverQuestion> questions, Long experienceId,
			java.util.List<Long> experienceIds, java.util.List<Long> jobRoleIds, String experienceType, String experienceText,
			@jakarta.validation.constraints.Size(max = 500) String question,
			@jakarta.validation.constraints.PositiveOrZero Long contextAfterId) {
		public CreateRequest(String feature, Long snapshotId, Long jobRoleId, Long experimentId, Long postingId,
				java.util.List<CoverQuestion> questions, Long experienceId, java.util.List<Long> experienceIds,
				java.util.List<Long> jobRoleIds) {
			this(feature, snapshotId, jobRoleId, experimentId, postingId, questions, experienceId, experienceIds, jobRoleIds, null, null, null, null);
		}
	}

	/**
	 * S-35 자소서 문항 한 개. text 는 첨삭(COVER_REVIEW)·다시 쓰기(COVER_REWRITE)에서 사용자가 쓴 글이다. 초안(COVER_DRAFT)은 쓰지 않는다.
	 * answers 는 다시 쓰기에서만 쓰는 보완 답변이다. 비었을 때 JSON 에 쓰지 않아 예전 작업의 요청 해시가 그대로다.
	 */
	public record CoverQuestion(String question, Integer limit, String text,
			@com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) java.util.List<CoverAnswer> answers) {
		public CoverQuestion(String question, Integer limit, String text) {
			this(question, limit, text, null);
		}
	}

	/** 첨삭의 보완 질문 하나와 사용자의 답. key 는 진단 항목 이름(ANSWER, RESULT 등)이다. */
	public record CoverAnswer(String key, String question, String answer) {
	}

	/**
	 * 요청·재시도(202)와 조회 응답. result 는 SUCCEEDED 일 때만, error 는 FAILED 일 때만 채운다.
	 * 요청 응답도 이 모양이라, 캐시나 같은 키 재요청으로 이미 끝난 작업도 결과를 바로 받는다.
	 * finishedAt 은 작업이 SUCCEEDED 나 FAILED 가 된 시각(서버 시간대, ISO-8601)이고 PENDING·RUNNING 이면 null 이다.
	 */
	public record JobResponse(long id, String feature, String status, JsonNode result, Error error,
			LocalDateTime finishedAt) {
	}

	public record Error(String code, String message) {
	}

	/** 최근 대화 목록(GET /api/assistant/history). latestJobId 는 상태와 상관없이 내 마지막 챗봇 작업이고 없으면 null 이다. */
	public record AssistantHistoryResponse(java.util.List<AssistantHistoryItem> items, boolean hasMore, Long latestJobId) {
	}

	/** result 는 AI 작업 조회의 result 와 같은 모양이다. */
	public record AssistantHistoryItem(long jobId, JsonNode result) {
	}

	/** 완료한 챗봇 작업 한 줄(ai_job + ai_result). */
	public record AssistantHistoryRow(long id, String body) {
	}

	/**
	 * 오늘 AI 한도. remaining 은 음수가 되지 않고, resetsAt 은 다음 한국 시간 자정(ISO-8601, +09:00)이다.
	 * unlimited 가 true(운영자)면 한도를 받지 않으므로 remaining 이 0이어도 요청할 수 있다.
	 */
	public record QuotaResponse(int limit, long used, long remaining, java.time.OffsetDateTime resetsAt,
			boolean unlimited) {
	}

	/** ai_job 한 행. SELECT 칸 순서를 맞춘다. */
	public record JobRow(long id, long ownerId, Long snapshotId, Long jobRoleId, Long postingId, Long experienceId, Long experimentId, String feature, String status, String inputHash,
			String idempotencyKey, LocalDateTime createdAt, LocalDateTime updatedAt) {
	}

	/** ai_job INSERT. id 는 생성 후 채워진다. */
	public static class JobInsert {
		private Long id;
		private final long ownerId;
		private final Long snapshotId;
		private final Long jobRoleId;
		private Long postingId;
		private Long experienceId;
		private Long experimentId;
		private final String feature;
		private final String idempotencyKey;
		private final String promptVersion;
		private final String model;

		public JobInsert(long ownerId, Long snapshotId, Long jobRoleId, String feature, String idempotencyKey,
				String promptVersion, String model) {
			this.ownerId = ownerId;
			this.snapshotId = snapshotId;
			this.jobRoleId = jobRoleId;
			this.feature = feature;
			this.idempotencyKey = idempotencyKey;
			this.promptVersion = promptVersion;
			this.model = model;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getOwnerId() {
			return ownerId;
		}

		public Long getSnapshotId() {
			return snapshotId;
		}

		public Long getJobRoleId() {
			return jobRoleId;
		}

		public Long getPostingId() {
			return postingId;
		}

		/** 공고 추출(EXTRACT) 작업만 채운다. */
		public JobInsert withPostingId(Long postingId) {
			this.postingId = postingId;
			return this;
		}

		public Long getExperienceId() {
			return experienceId;
		}

		/** 역량 추천(SKILL_TAG) 작업만 채운다. 대상 경험 id. */
		public JobInsert withExperienceId(Long experienceId) {
			this.experienceId = experienceId;
			return this;
		}

		public Long getExperimentId() {
			return experimentId;
		}

		/** 회고 코칭(RETRO) 작업만 채운다. 대상 실험 id. 알림에서 회고 화면으로 이동할 때 쓴다. */
		public JobInsert withExperimentId(Long experimentId) {
			this.experimentId = experimentId;
			return this;
		}

		public String getFeature() {
			return feature;
		}

		public String getIdempotencyKey() {
			return idempotencyKey;
		}

		public String getPromptVersion() {
			return promptVersion;
		}

		public String getModel() {
			return model;
		}
	}

	/** 실험 제안에 쓰는 프로필 값. 사용자가 아직 프로필을 안 만들었으면 행이 없다. */
	public record ProfileRow(Integer weeklyMinutes, String projectName,
			java.time.LocalDate projectEndDate) {
	}

	/** 같은 직무의 이전 실험 (최신순). 같은 일을 다시 제안하지 않게 모델에 준다. */
	public record PastExperimentRow(String task, String status, int budgetMinutes) {
	}

	/**
	 * 회고 코칭(RETRO)에 쓰는 내 실험 + 회고 + 제안의 회고 질문. 회고가 없으면 retroId 가 null.
	 * SELECT 칸 순서를 맞춘다.
	 */
	public record RetroExperimentRow(long id, long jobRoleId, String jobRoleName, String task, int budgetMinutes,
			String expectedOutput, String criterion, String retroQuestion, String status, Long beforeSnapshotId,
			Long afterSnapshotId, Long retroId, String actual, String outputLink, String difficulty,
			Integer retryIntent) {
	}

	/** experiment_proposal INSERT. 추천 이유·근거는 ai_result 본문에만 있다. */
	public record ProposalInsert(long aiJobId, long userId, long jobRoleId, String task, int budgetMinutes,
			String expectedOutput, String criterion, String retroQuestion) {
	}

	/** 추출할 공고. 직무 이름은 모델이 문맥을 알게 넣는다. */
	public record ExtractPostingRow(long id, String title, String company, String jobRoleName, String body,
			String evalSplit) {
	}

	/** 역량 사전 한 줄. 추출 결과의 competencyId 는 이 안에서만 고른다. */
	public record CompetencyRow(long id, String name) {
	}

	/** 추출 결과로 넣는 요구 역량. 기술이 있으면 competencyId 는 비우고 기술의 역량을 쓴다. */
	public record RequirementInsert(long postingId, Long competencyId, Long skillId, String requirementType,
			String quote, int quoteStart, int quoteEnd) {
	}

	/** skill INSERT. id 는 생성 후 채워진다. */
	public static class SkillInsert {
		private Long id;
		private final long competencyId;
		private final String name;

		public SkillInsert(long competencyId, String name) {
			this.competencyId = competencyId;
			this.name = name;
		}

		public Long getId() {
			return id;
		}

		public void setId(Long id) {
			this.id = id;
		}

		public long getCompetencyId() {
			return competencyId;
		}

		public String getName() {
			return name;
		}
	}

	/** 공고 도우미(POSTING_HELPER)가 보는 공고. 본문은 보내지 않아서 칸에 없다. */
	public record HelperPostingRow(long id, String title, String company, String jobRoleName, String evalSplit) {
	}

	/** 공고 도우미에 줄 내 경험 한 건. 산출물 링크는 보내지 않는다. */
	public record HelperExperienceRow(long id, java.time.LocalDate doneDate, String type, String task) {
	}

	/** 역량 추천(SKILL_TAG, B1)에 줄 내 경험. 종류·내용·판 번호만 읽고 산출물 링크·날짜는 읽지 않는다. */
	public record SkillTagExperienceRow(String type, String task, int revision) {
	}

	/** 경험에 붙은 역량 이름 한 줄. */
	public record HelperCompetencyRow(long experienceId, String name) {
	}

	/** 기술 하나의 별칭 한 줄. */
	public record SkillAliasRow(long skillId, String alias) {
	}

	/** 검수된 공고 요구 문장 한 줄. */
	public record PostingQuoteRow(long id, long jobRoleId, String requirementType, String quote, long postingId) {
	}

}
