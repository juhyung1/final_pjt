package com.ssafy.jobslab.domain.ai.dto;

import java.time.LocalDateTime;

import jakarta.validation.constraints.NotBlank;
import tools.jackson.databind.JsonNode;

/** API 명세 2.6 AI 작업의 요청·응답과 DB 행. */
public final class AiJobDtos {

	private AiJobDtos() {
	}

	/** feature 는 지금 BRIEFING 만 받는다. EXPERIMENT 는 W1-13, RETRO 는 W2 에서 연다. */
	public record CreateRequest(@NotBlank String feature, Long snapshotId, Long jobRoleId, Long experimentId) {
	}

	/**
	 * 요청·재시도(202)와 조회 응답. result 는 SUCCEEDED 일 때만, error 는 FAILED 일 때만 채운다.
	 * 요청 응답도 이 모양이라, 캐시나 같은 키 재요청으로 이미 끝난 작업도 결과를 바로 받는다.
	 */
	public record JobResponse(long id, String feature, String status, JsonNode result, Error error) {
	}

	public record Error(String code, String message) {
	}

	/** ai_job 한 행. SELECT 칸 순서를 맞춘다. */
	public record JobRow(long id, long ownerId, Long snapshotId, String feature, String status, String inputHash,
			String idempotencyKey, LocalDateTime createdAt) {
	}

	/** ai_job INSERT. id 는 생성 후 채워진다. */
	public static class JobInsert {
		private Long id;
		private final long ownerId;
		private final Long snapshotId;
		private final String feature;
		private final String idempotencyKey;
		private final String promptVersion;
		private final String model;

		public JobInsert(long ownerId, Long snapshotId, String feature, String idempotencyKey, String promptVersion,
				String model) {
			this.ownerId = ownerId;
			this.snapshotId = snapshotId;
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

	/** 검수된 공고 요구 문장 한 줄. */
	public record PostingQuoteRow(long id, long jobRoleId, String requirementType, String quote) {
	}

}
