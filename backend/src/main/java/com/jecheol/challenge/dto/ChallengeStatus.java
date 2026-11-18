package com.jecheol.challenge.dto;

import java.time.LocalDate;

/** 서버가 한국 날짜 기준으로 계산하는 챌린지 상태 (docs/api-contract.md 7장). 시작일·종료일 당일 포함. */
public enum ChallengeStatus {
    UPCOMING, ONGOING, ENDED;

    public static ChallengeStatus of(LocalDate start, LocalDate end, LocalDate today) {
        if (today.isBefore(start)) {
            return UPCOMING;
        }
        return today.isAfter(end) ? ENDED : ONGOING;
    }
}
