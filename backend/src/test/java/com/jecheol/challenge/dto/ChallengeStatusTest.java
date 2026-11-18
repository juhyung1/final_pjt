package com.jecheol.challenge.dto;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** 시작일·종료일 당일은 진행 중 */
class ChallengeStatusTest {

    static final LocalDate START = LocalDate.of(2026, 11, 1);
    static final LocalDate END = LocalDate.of(2026, 11, 30);

    @Test
    void 시작_전날은_예정() {
        assertThat(ChallengeStatus.of(START, END, START.minusDays(1))).isEqualTo(ChallengeStatus.UPCOMING);
    }

    @Test
    void 시작일과_종료일_당일은_진행중() {
        assertThat(ChallengeStatus.of(START, END, START)).isEqualTo(ChallengeStatus.ONGOING);
        assertThat(ChallengeStatus.of(START, END, END)).isEqualTo(ChallengeStatus.ONGOING);
    }

    @Test
    void 종료_다음날은_종료() {
        assertThat(ChallengeStatus.of(START, END, END.plusDays(1))).isEqualTo(ChallengeStatus.ENDED);
    }
}
