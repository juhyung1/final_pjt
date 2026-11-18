package com.jecheol.challenge.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** 챌린지 응답 타입 모음 (docs/api-contract.md 7장). */
public final class ChallengeResponses {

    private ChallengeResponses() {
    }

    public record Summary(
            Long challengeId, String title, String imageUrl,
            LocalDate startDate, LocalDate endDate, int targetCount,
            ChallengeStatus status, int participantCount
    ) {
        public static Summary of(ChallengeRow r, LocalDate today) {
            return new Summary(r.getChallengeId(), r.getTitle(), r.getImageUrl(), r.getStartDate(), r.getEndDate(),
                    r.getTargetCount(), ChallengeStatus.of(r.getStartDate(), r.getEndDate(), today),
                    r.getParticipantCount());
        }
    }

    /** ChallengeSummary + description, ingredient, joinedByMe */
    public record Detail(
            Long challengeId, String title, String imageUrl,
            LocalDate startDate, LocalDate endDate, int targetCount,
            ChallengeStatus status, int participantCount,
            String description, IngredientRef ingredient, boolean joinedByMe
    ) {
        public static Detail of(ChallengeRow r, LocalDate today) {
            return new Detail(r.getChallengeId(), r.getTitle(), r.getImageUrl(), r.getStartDate(), r.getEndDate(),
                    r.getTargetCount(), ChallengeStatus.of(r.getStartDate(), r.getEndDate(), today),
                    r.getParticipantCount(), r.getDescription(),
                    r.getIngredientId() == null ? null : new IngredientRef(r.getIngredientId(), r.getIngredientName()),
                    r.isJoinedByMe());
        }
    }

    public record IngredientRef(Long ingredientId, String name) {
    }

    public record Progress(Long challengeId, LocalDateTime joinedAt, int currentCount, int targetCount,
                           boolean completed) {
    }
}
