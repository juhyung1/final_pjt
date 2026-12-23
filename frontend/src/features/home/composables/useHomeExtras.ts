import { computed, onMounted, ref } from 'vue'
import { listAnalyses } from '@/api/analyses'
import { listChallenges } from '@/api/challenges'
import { seoulToday } from '@/api/challengeStreak'
import { checkinWrittenDate, listCheckins } from '@/api/checkins'
import { listExperiences } from '@/api/experiences'
import { getMyInterestRoleIds } from '@/api/postings'
import { getSchedules } from '@/api/schedules'
import { listScraps } from '@/api/scraps'
import { useAllApplications } from '@/features/application/composables/useAllApplications'
import type { AnalysisHistoryItem } from '@/types/analysis'
import { addDays } from '@/utils/calendar'
import { experienceTitle } from '@/utils/experienceTitle'
import { homeStreak, weekDays } from '@/utils/homeDates'
import { buildHomeTrend, readTrendHistory, TREND_MAX_DAYS } from '../homeTrend.ts'
import { applicationCounts, currentChallenge, rolePreview, upcomingRows } from '../homeView.ts'
import type { HomeChallenge, HomeScheduleRow } from '../homeView.ts'

/**
 * S-05 홈의 카드 중 GET /home 에 없는 값: 직무 분석 이력, 이번 주 체크아웃, 다가오는 일정, 관심 공고 전체 개수, 최근 기록의 제목,
 * 참여 중인 챌린지, 지원 단계별 개수, 관심 직무 점수.
 * 각각 따로 불러오고, 하나가 실패해도 그 카드만 비어 보이게 한다(홈 전체를 오류로 만들지 않는다).
 */
export function useHomeExtras() {
  const today = seoulToday()
  const analyses = ref<AnalysisHistoryItem[]>([])
  const recentTitles = ref<Record<number, string>>({})
  const checkinDates = ref<string[]>([])
  const scheduleRows = ref<HomeScheduleRow[]>([])
  const scrapTotal = ref<number | null>(null)
  const challenge = ref<HomeChallenge | null>(null)
  const interestRoleIds = ref<number[]>([])
  // 실패하면 items 가 빈 채로 남아 단계별 개수 줄만 보이지 않는다.
  const applications = useAllApplications()
  // 분석 카드만 불러오는 동안의 자리 표시를 둔다(이력에 따라 카드 높이가 크게 달라진다).
  const analysisLoading = ref(true)

  async function loadAnalysis() {
    try {
      analyses.value = await readTrendHistory((page) => listAnalyses({ page }), today)
    } finally {
      analysisLoading.value = false
    }
  }

  async function loadCheckins() {
    // 이번 주와 연속 기록만 보면 되므로 최근 50건(1쪽)이면 충분하다.
    // 1분 체크아웃의 날짜(doneDate)는 경험 기록의 날짜라서, 체크아웃을 남긴 날(createdDate)로 센다. 남긴 순서로 받아 오늘 남긴 것이 1쪽에 든다.
    const checkins = await listCheckins({ maxPages: 1, sort: 'createdAt' })
    checkinDates.value = checkins.map(checkinWrittenDate)
  }

  async function loadSchedules() {
    const { items } = await getSchedules({ from: today, to: addDays(today, 30) })
    scheduleRows.value = upcomingRows(items, today, 4)
  }

  async function loadScraps() {
    scrapTotal.value = (await listScraps(0)).totalElements
  }

  // 홈 응답의 최근 기록에는 제목이 없어 기록 목록에서 제목만 가져온다(실패하면 한 일 첫 줄로 보인다).
  async function loadRecentTitles() {
    const { content } = await listExperiences({ page: 0, size: 10 })
    recentTitles.value = Object.fromEntries(content.map((e) => [e.id, experienceTitle(e)]))
  }

  async function loadChallenge() {
    challenge.value = currentChallenge(await listChallenges(), today)
  }

  async function loadInterestRoles() {
    interestRoleIds.value = await getMyInterestRoleIds()
  }

  onMounted(() => {
    // 실패는 각 카드의 빈 상태로 보인다. 오류 문구를 홈에 쌓지 않는다.
    for (const load of [
      loadAnalysis,
      loadCheckins,
      loadSchedules,
      loadScraps,
      loadRecentTitles,
      loadChallenge,
      loadInterestRoles,
      applications.load,
    ])
      load().catch(() => undefined)
  })

  const week = computed(() => weekDays(today, checkinDates.value))
  const streak = computed(() => homeStreak(today, checkinDates.value))
  const applicationSteps = computed(() => applicationCounts(applications.items.value))
  const roleScores = computed(() =>
    rolePreview(
      buildHomeTrend(analyses.value, today, TREND_MAX_DAYS).series,
      interestRoleIds.value,
    ),
  )
  // 목록은 최신 분석이 먼저다. 분석 뒤에 기록이 바뀌면 서버가 상태를 STALE·INVALIDATED 로 바꾼다.
  const needsReanalysis = computed(
    () => analyses.value[0] !== undefined && analyses.value[0].status !== 'CURRENT',
  )

  return {
    today,
    analyses,
    analysisLoading,
    needsReanalysis,
    week,
    streak,
    scheduleRows,
    scrapTotal,
    recentTitles,
    challenge,
    applicationSteps,
    roleScores,
  }
}
