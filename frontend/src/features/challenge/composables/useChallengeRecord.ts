import { computed, type Ref } from 'vue'
import { buildCalendar, seoulToday, summarizeStreak } from '@/api/challengeStreak'
import type { ChallengeDetail } from '@/types/challenge'

/**
 * S-27 기록 현황(JL13): 인증 내역의 날짜로 화면에서 계산한다(서버 변경 없음). 규칙은 api/challengeStreak.ts 에 있다.
 * 오늘은 Asia/Seoul 날짜. 상세를 새로 읽을 때마다(challenge 가 바뀔 때) 다시 구한다.
 */
export function useChallengeRecord(challenge: Ref<ChallengeDetail | null>) {
  const today = computed(() => (challenge.value ? seoulToday() : ''))

  const record = computed(() => {
    const c = challenge.value
    const p = c?.participation
    if (!c || !p) return null
    return summarizeStreak({
      certifications: p.certifications,
      startDate: c.startDate,
      endDate: c.endDate,
      period: c.period,
      today: today.value,
      achieved: p.progress.achieved,
      targetCount: p.progress.targetCount,
    })
  })

  const weeks = computed(() => {
    const c = challenge.value
    return c && record.value
      ? buildCalendar({
          startDate: c.startDate,
          endDate: c.endDate,
          today: today.value,
          recordedCounts: record.value.recordedCounts,
          futureCounts: record.value.futureCounts,
        })
      : []
  })

  return { today, record, weeks }
}
