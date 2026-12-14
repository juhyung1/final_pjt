import { computed, onMounted, ref } from 'vue'
import { getLatestAnalysis } from '@/api/analyses'
import { seoulToday } from '@/api/challengeStreak'
import { checkinWrittenDate, listCheckins } from '@/api/checkins'
import { getSchedules } from '@/api/schedules'
import { listScraps } from '@/api/scraps'
import { addDays } from '@/utils/calendar'
import { checkinStreak, homeDateLabel, weekDays } from '@/utils/homeDates'
import { topJobScores, upcomingRows } from '../homeView.ts'
import type { HomeJobScore, HomeScheduleRow } from '../homeView.ts'

/**
 * S-05 홈의 카드 중 GET /home 에 없는 값: 내 직무 분석(최신 분석), 이번 주 체크인, 다가오는 일정, 관심 공고 전체 개수.
 * 각각 따로 불러오고, 하나가 실패해도 그 카드만 비어 보이게 한다(홈 전체를 오류로 만들지 않는다).
 */
export function useHomeExtras() {
  const today = seoulToday()
  const jobScores = ref<HomeJobScore[]>([])
  const analysisDate = ref('')
  const checkinDates = ref<string[]>([])
  const scheduleRows = ref<HomeScheduleRow[]>([])
  const scrapTotal = ref<number | null>(null)

  async function loadAnalysis() {
    const analysis = await getLatestAnalysis()
    jobScores.value = analysis ? topJobScores(analysis.scores) : []
    analysisDate.value = analysis?.periodEnd ?? ''
  }

  async function loadCheckins() {
    // 이번 주와 연속 기록만 보면 되므로 최근 50건(1쪽)이면 충분하다.
    // 1분 체크인의 날짜(doneDate)는 경험 기록의 날짜라서, 체크인을 남긴 날(createdDate)로 센다. 남긴 순서로 받아 오늘 남긴 것이 1쪽에 든다.
    const checkins = await listCheckins({ maxPages: 1, sort: 'createdAt' })
    checkinDates.value = checkins.map(checkinWrittenDate)
  }

  async function loadSchedules() {
    const { items } = await getSchedules({ from: today, to: addDays(today, 30) })
    scheduleRows.value = upcomingRows(items, today)
  }

  async function loadScraps() {
    scrapTotal.value = (await listScraps(0)).totalElements
  }

  onMounted(() => {
    // 실패는 각 카드의 빈 상태로 보인다. 오류 문구를 홈에 쌓지 않는다.
    for (const load of [loadAnalysis, loadCheckins, loadSchedules, loadScraps])
      load().catch(() => undefined)
  })

  const week = computed(() => weekDays(today, checkinDates.value))
  const streak = computed(() => checkinStreak(today, checkinDates.value))
  const dateLabel = homeDateLabel(today)
  // "12월 11일 실험 회고까지 반영한 결과예요": 분석 기간의 끝 날짜까지 쌓인 기록으로 계산했다는 뜻이다.
  const analysisText = computed(() =>
    analysisDate.value
      ? `${Number(analysisDate.value.slice(5, 7))}월 ${Number(analysisDate.value.slice(8, 10))}일 실험 회고까지 반영한 결과예요`
      : '',
  )

  return { today, dateLabel, jobScores, analysisText, week, streak, scheduleRows, scrapTotal }
}
