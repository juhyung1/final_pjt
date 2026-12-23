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
            "COVER_REWRITE", "자소서 다시 쓰기",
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

    @Test void 팀_알림_문장에_경험과_팀_이름이_들어가고_20자를_넘으면_말줄임이다() {
        assertThat(NotificationMessages.teamFeedback("회원가입 API 통합 테스트 작성")).isEqualTo("내 경험 '회원가입 API 통합 테스트 작성'에 새 피드백이 도착했어요.");
        assertThat(NotificationMessages.feedbackAdopted("회원가입 API 통합 테스트 작성")).isEqualTo("'회원가입 API 통합 테스트 작성'에 남긴 내 피드백이 채택됐어요.");
        assertThat(NotificationMessages.teamJoined("QA 점검 스터디")).isEqualTo("새 팀원이 'QA 점검 스터디' 팀에 합류했어요.");
        assertThat(NotificationMessages.teamFeedback("가나다라마바사아자차카타파하가나다라마바사아")).isEqualTo("내 경험 '가나다라마바사아자차카타파하가나다라마바…'에 새 피드백이 도착했어요.");
        assertThat(NotificationMessages.teamFeedback("두 줄\n  제목")).isEqualTo("내 경험 '두 줄 제목'에 새 피드백이 도착했어요.");
    }

    @Test void 이름이_없으면_팀_알림은_기본_문장이다() {
        for (String blank : new String[] {null, "", "   "}) {
            assertThat(NotificationMessages.teamFeedback(blank)).isEqualTo(NotificationMessages.of(NotificationType.TEAM_FEEDBACK));
            assertThat(NotificationMessages.feedbackAdopted(blank)).isEqualTo(NotificationMessages.of(NotificationType.FEEDBACK_ADOPTED));
            assertThat(NotificationMessages.teamJoined(blank)).isEqualTo(NotificationMessages.of(NotificationType.TEAM_JOINED));
        }
    }
}
