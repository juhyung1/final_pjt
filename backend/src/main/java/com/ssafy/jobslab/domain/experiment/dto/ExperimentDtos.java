package com.ssafy.jobslab.domain.experiment.dto;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

/**
 * API 명세 2.7 실험 (JL08) 요청·응답과 DB 행.
 * 입력 범위는 화면(frontend/src/api/experiments.js)과 같다: 할 일 500자, 시간 5~600분, 결과물·완료 조건 200자.
 */
public final class ExperimentDtos {

	public static final int MAX_TASK = 500;
	public static final int MIN_BUDGET = 5;
	public static final int MAX_BUDGET = 600;
	public static final int MAX_TEXT = 200;
	static final int MAX_STOP_REASON = 255;
	static final int MAX_ACTUAL = 2000;
	static final int MAX_LINK = 500;
	/** 회고 결과물 링크 개수 상한 (빈 항목을 뺀 뒤 센다). */
	public static final int MAX_LINKS = 5;
	static final String LINK_MESSAGE = "http:// 또는 https:// 로 시작하는 주소를 적어 주세요.";
	/** 빈 값이거나 http(s)://호스트... 형식. 호스트가 비면(https://?) 거른다. */
	static final String HTTP_URL = "^$|^(?i)https?://[^\\s/?#]+\\S*$";
	/** 공백만 있는 값을 막는다. null 은 통과한다(수정하지 않음). */
	static final String NOT_BLANK = "(?s).*\\S.*";

	private ExperimentDtos() {
	}

	/** GET /experiment-proposals 응답. availableMinutes 는 제안할 때 쓴 가용 시간이다. */
	public record ProposalListResponse(List<ProposalResponse> content, int availableMinutes) {
	}

	/**
	 * AI 제안 한 건. reason·evidence 는 ai_result 본문에서, 나머지는 experiment_proposal 행에서 온다.
	 * experimentId 는 이미 수락했으면 그 실험 id.
	 */
	public record ProposalResponse(long id, long aiJobId, long jobRoleId, String jobRoleName, String task,
			String reason, int budgetMinutes, String expectedOutput, String criterion, String retroQuestion,
			JsonNode evidence, Long experimentId) {
	}

	/** 수락할 때 고칠 값. 비운 칸은 제안 그대로 쓴다. */
	public record AcceptRequest(
			@Pattern(regexp = NOT_BLANK, message = "할 일을 적어 주세요.") @Size(max = MAX_TASK) String task,
			@Min(MIN_BUDGET) @Max(MAX_BUDGET) Integer budgetMinutes,
			@Size(max = MAX_TEXT) String expectedOutput,
			@Size(max = MAX_TEXT) String criterion) {
	}

	/** 직접 작성. */
	public record CreateRequest(
			@NotNull Long jobRoleId,
			@NotBlank @Size(max = MAX_TASK) String task,
			@NotNull @Min(MIN_BUDGET) @Max(MAX_BUDGET) Integer budgetMinutes,
			@Size(max = MAX_TEXT) String expectedOutput,
			@Size(max = MAX_TEXT) String criterion) {
	}

	/** 계획 수정 (PLANNED 일 때만). 보낸 칸만 바꾼다. 결과물·완료 조건을 빈 문자열로 보내면 지운다. */
	public record UpdateRequest(
			@Pattern(regexp = NOT_BLANK, message = "할 일을 적어 주세요.") @Size(max = MAX_TASK) String task,
			@Min(MIN_BUDGET) @Max(MAX_BUDGET) Integer budgetMinutes,
			@Size(max = MAX_TEXT) String expectedOutput,
			@Size(max = MAX_TEXT) String criterion) {
	}

	/** PATCH /api/experiments/{id}/status. 시작(IN_PROGRESS)·중단(STOPPED). 완료는 회고 저장이 한다. */
	public record StatusRequest(@NotBlank(message = "바꿀 상태를 골라 주세요.") String status,
			@Size(max = MAX_STOP_REASON) String stopReason) {
	}

	/**
	 * PUT /api/experiments/{id}/retrospective. 실제 한 일만 필수. 길이는 화면(experiments.js)과 같다.
	 * 결과물 링크는 outputLinks(최대 5개)가 있으면(null 이 아니면) 그것이 이기고, 없으면 예전 단일 outputLink 를 한 개짜리 목록으로 본다.
	 * outputLinks 는 만들 때 각 항목의 앞뒤 공백을 지우고 빈 항목을 버린다(순서 유지). 검사는 그 뒤 값으로 한다.
	 */
	public record RetrospectiveRequest(
			@NotBlank(message = "실제로 한 일을 적어 주세요.") @Size(max = MAX_ACTUAL) String actual,
			@Size(max = MAX_LINK) @Pattern(regexp = HTTP_URL, message = LINK_MESSAGE) String outputLink,
			@Size(max = MAX_LINKS, message = "결과물 링크는 최대 5개까지 적을 수 있어요.") List<@Size(max = MAX_LINK) @Pattern(regexp = HTTP_URL, message = LINK_MESSAGE) String> outputLinks,
			@Size(max = MAX_TEXT) String difficulty,
			@Min(1) @Max(5) Integer retryIntent) {

		public RetrospectiveRequest {
			if (outputLinks != null) {
				outputLinks = outputLinks.stream().filter(Objects::nonNull).map(String::strip).filter(s -> !s.isEmpty())
						.toList();
				// 목록이 이기면 예전 칸은 쓰지 않으므로 검사(@Valid)에서도 빼려고 비운다. 남겨 두면 쓰지도 않는 값 때문에 400 이 난다.
				outputLink = null;
			}
		}

		/** 저장할 링크 목록. outputLinks 가 이기고, 없으면 outputLink(비어 있지 않을 때)를 한 개짜리로 본다. 항상 새로 만든 불변 목록. */
		public List<String> links() {
			if (outputLinks != null) {
				return outputLinks;
			}
			return outputLink == null || outputLink.isBlank() ? List.of() : List.of(outputLink.strip());
		}
	}

	public record ExperimentResponse(long id, long jobRoleId, String jobRoleName, Long proposalId, String task,
			int budgetMinutes, String expectedOutput, String criterion, String status, String stopReason,
			Long beforeSnapshotId, Long afterSnapshotId, Retrospective retrospective, LocalDateTime createdAt,
			LocalDateTime updatedAt) {
	}

	/**
	 * 회고 (W2-02 에서 저장). 없으면 null. outputLinks 는 항상 있고(없으면 []), outputLink 는 그 첫 링크(없으면 null)로
	 * 예전 화면과의 호환을 위해 남긴다.
	 */
	public record Retrospective(String actual, String outputLink, List<String> outputLinks, String difficulty,
			Integer retryIntent, LocalDateTime createdAt) {
	}

	/** experiment_proposal 한 행과 수락한 실험 id. SELECT 칸 순서를 맞춘다. */
	public record ProposalRow(long id, long aiJobId, long userId, long jobRoleId, String jobRoleName, String task,
			int budgetMinutes, String expectedOutput, String criterion, String retroQuestion, Long experimentId) {
	}

	/** experiment 한 행 + 직무 이름 + 회고(LEFT JOIN). SELECT 칸 순서를 맞춘다. */
	public record ExperimentRow(long id, long ownerId, long jobRoleId, String jobRoleName, Long proposalId,
			String task, int budgetMinutes, String expectedOutput, String criterion, String status, String stopReason,
			Long beforeSnapshotId, Long afterSnapshotId, LocalDateTime createdAt, LocalDateTime updatedAt,
			Long retroId, String actual, String outputLink, String outputLinks, String difficulty, Integer retryIntent,
			LocalDateTime retroCreatedAt) {
	}

	/** experiment INSERT. id 는 생성 후 채워진다. */
	public static class ExperimentInsert {
		private Long id;
		private final long ownerId;
		private final Long proposalId;
		private final long jobRoleId;
		private final String task;
		private final int budgetMinutes;
		private final String expectedOutput;
		private final String criterion;

		public ExperimentInsert(long ownerId, Long proposalId, long jobRoleId, String task, int budgetMinutes,
				String expectedOutput, String criterion) {
			this.ownerId = ownerId;
			this.proposalId = proposalId;
			this.jobRoleId = jobRoleId;
			this.task = task;
			this.budgetMinutes = budgetMinutes;
			this.expectedOutput = expectedOutput;
			this.criterion = criterion;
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

		public Long getProposalId() {
			return proposalId;
		}

		public long getJobRoleId() {
			return jobRoleId;
		}

		public String getTask() {
			return task;
		}

		public int getBudgetMinutes() {
			return budgetMinutes;
		}

		public String getExpectedOutput() {
			return expectedOutput;
		}

		public String getCriterion() {
			return criterion;
		}
	}

}
