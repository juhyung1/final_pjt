package com.ssafy.jobslab.domain.notification;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.Test;

/** AI 작업 알림 문장이 기능마다 다르고, 모르는 기능은 기본 문장으로 돌아가는지 본다(DB 없이). */
class NotificationMessagesTest {

    private static final Map<String, String> NAMES = Map.of(
            "BRIEFING", "직무 분석 브리핑",
            "EXPERIMENT", "실험 제안",
            "RETRO", "회고 코칭",
            "SKILL_TAG", "역량 추천",
            "COVER_DRAFT", "자소서 초안",
            "COVER_REVIEW", "자소서 첨삭",
            "POSTING_HELPER", "공고 도우미",
            "JOB_COMPARE", "직무 비교");

    @Test void 기능마다_성공_실패_문장에_기능_이름이_들어간다() {
        NAMES.forEach((feature, name) -> {
            assertThat(NotificationMessages.ofAiJob(NotificationType.AI_JOB_SUCCEEDED, feature)).isEqualTo(name + " 결과가 준비됐어요.");
            assertThat(NotificationMessages.ofAiJob(NotificationType.AI_JOB_FAILED, feature)).isEqualTo(name + " 작업이 실패했어요. 다시 시도해 주세요.");
        });
    }

    @Test void 모르는_기능이나_null_은_기본_문장이다() {
        for (String feature : new String[] {"EXTRACT", "GAP", "", null}) {
            assertThat(NotificationMessages.ofAiJob(NotificationType.AI_JOB_SUCCEEDED, feature)).isEqualTo("AI 작업이 완료됐어요.");
            assertThat(NotificationMessages.ofAiJob(NotificationType.AI_JOB_FAILED, feature)).isEqualTo("AI 작업이 실패했어요. 다시 시도해 주세요.");
        }
    }

    @Test void AI_알림이_아닌_종류는_기능이_있어도_기본_문장이다() {
        assertThat(NotificationMessages.ofAiJob(NotificationType.POST_COMMENT, "BRIEFING")).isEqualTo(NotificationMessages.of(NotificationType.POST_COMMENT));
    }
}
