package com.ssafy.jobslab.domain.coverletter.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** 내가 쓴 자소서의 요청·응답 모양 (WT-07, 12/23). */
public final class CoverLetterDtos {

	public static final int MAX_QUESTIONS = 3;
	/** AI 요청 한도(문항 200자·글 3000자)보다 넉넉하다. 한도를 넘긴 글도 잃지 않게 저장은 받는다. */
	public static final int MAX_QUESTION_CHARS = 500;
	public static final int MAX_TEXT_CHARS = 5000;
	public static final int MIN_LIMIT = 100;
	public static final int MAX_LIMIT = 2000;
	public static final int MAX_EXCLUDED = 50;

	private CoverLetterDtos() {
	}

	/** 문항 한 개. limit 은 글자 수 제한, text 는 내가 쓴 글이다. */
	public record Question(String question, int limit, String text) {
	}

	/** baseVersion 은 화면이 읽었던 version 이다. 저장된 글이 없던 화면은 0 을 보낸다. */
	public record SaveRequest(List<Question> questions, List<Long> excludedExperienceIds, boolean finished, long baseVersion) {
	}

	public record CoverLetter(long postingId, List<Question> questions, List<Long> excludedExperienceIds, boolean finished,
			long version, LocalDateTime updatedAt) {
	}

	/**
	 * 목록 한 줄. status 는 WRITING(저장한 글)·FINISHED(최종본)·AI_ONLY(AI 초안·첨삭만 있고 저장한 글은 없음).
	 * AI_ONLY 만 aiJobId·aiFeature 가 있고 문항 수는 0 이다.
	 */
	public record Item(long postingId, String title, String company, LocalDate expiresAt, boolean expired, String status,
			int questionCount, int writtenCount, Long aiJobId, String aiFeature, LocalDateTime updatedAt) {
	}

	// ---- DB 행. SELECT 칸 순서와 맞춘다. ----

	public record Row(long postingId, String questions, String excludedExperienceIds, boolean finished, long version,
			LocalDateTime updatedAt) {
	}

	public record ListRow(long postingId, String title, String company, LocalDate expiresAt, String questions, boolean finished,
			LocalDateTime updatedAt) {
	}

	public record AiRow(long postingId, String title, String company, LocalDate expiresAt, long aiJobId, String aiFeature,
			LocalDateTime updatedAt) {
	}

}
