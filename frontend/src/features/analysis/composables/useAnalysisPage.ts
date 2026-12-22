import { onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { createAnalysis, defaultPeriod, getLatestAnalysis, validatePeriod } from '@/api/analyses'
import { toApiError } from '@/api/http'
import { listExperiences } from '@/api/experiences'
import { useRefetchOnVisible } from '@/composables/useRefetchOnVisible'
import { WIDE_PERIOD_DAYS, rerunPeriod } from '@/utils/analysisRerun'
import type { Analysis, AnalysisPeriod } from '@/types/analysis'
import type { ApiError } from '@/types/api'

/** 분석 실행 실패 안내. 서버 오류(ApiError)이거나 화면이 직접 정한 문구다. */
export interface RunError {
  message: string
  requestId?: string | null
}

/**
 * S-10 직무 분석 화면의 데이터와 동작: 최신 분석 읽기, 분석 기간 선택, 분석 실행.
 * 403 이면 홈으로 보낸다. 오래된 응답이 새 응답을 덮지 않도록 요청마다 번호를 붙인다.
 */
export function useAnalysisPage() {
  const router = useRouter()

  const analysis = ref<Analysis | null>(null)
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)
  const hasRecords = ref<boolean | null>(null) // 분석이 없을 때만 확인한다. 모르면 null

  const running = ref(false)
  const runError = ref<RunError | null>(null)
  // 분석 요청이 응답 없이 끊겼을 때 같은 키로 다시 보내려고 기억한다. 서버가 이미 받았어도 분석이 둘이 되지 않는다.
  let pendingRun: (AnalysisPeriod & { key: string }) | null = null

  // 분석할 기간. 분석이 있으면 직전 분석의 기간으로 시작하고(load), 없을 때만 오늘까지 최근 14일이다.
  // 화면에서 7·14·30일이나 직접 지정으로 바꿀 수 있다.
  const selectedPeriod = ref<AnalysisPeriod>(defaultPeriod())
  const periodError = ref('')
  watch(selectedPeriod, () => {
    periodError.value = ''
  })

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await getLatestAnalysis()
      if (seq !== requestSeq) return
      analysis.value = data
      // 다시 분석이 기본 기간(최근 14일)으로 돌아가 4분면이 비는 일을 막으려고 직전 분석의 기간으로 맞춘다.
      if (data) selectedPeriod.value = rerunPeriod(data)
      if (data === null) await checkRecords(seq)
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      analysis.value = null
      error.value = err
    } finally {
      if (seq === requestSeq) {
        loading.value = false
        loaded.value = true
      }
    }
  }

  // 다른 화면에서 경험·체크아웃을 고치고 돌아왔을 때 최신 분석을 다시 읽는다(12/04 결정).
  // 읽기 요청만 하고, 보던 내용·고른 기간은 그대로 둔다. 실패해도 지금 화면을 지우지 않는다.
  // 분석을 실행하면 번호를 올려, 그 전에 시작한 새로고침의 오래된 응답이 실행 결과를 덮지 못하게 한다.
  let runEpoch = 0
  async function refresh() {
    if (loading.value || running.value || !loaded.value) return
    const seq = ++requestSeq
    const epoch = runEpoch
    loading.value = true
    try {
      const data = await getLatestAnalysis()
      if (seq !== requestSeq || epoch !== runEpoch || running.value) return
      error.value = null
      if (JSON.stringify(data) !== JSON.stringify(analysis.value)) analysis.value = data
      if (data === null) await checkRecords(seq)
    } catch (e) {
      if (seq !== requestSeq) return
      if (toApiError(e).status === 403) router.push('/')
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  // 분석이 없을 때, 경험 기록이 하나도 없으면 분석 대신 기록하러 가자고 안내한다.
  async function checkRecords(seq: number) {
    try {
      const page = await listExperiences({ page: 0, size: 1 })
      if (seq === requestSeq) hasRecords.value = (page.totalElements ?? page.content.length) > 0
    } catch {
      // 확인하지 못하면 분석하기를 그대로 보여 준다. 분석을 눌렀을 때 서버가 기록이 없는지 알려 준다.
      if (seq === requestSeq) hasRecords.value = null
    }
  }

  async function runAnalysis() {
    if (running.value) return
    running.value = true
    runEpoch++
    runError.value = null
    // 고른 기간을 서버 규칙대로 먼저 검사한다. 틀리면 요청하지 않는다.
    periodError.value = validatePeriod(selectedPeriod.value)
    if (periodError.value) {
      running.value = false
      return
    }
    const period = { ...selectedPeriod.value }
    if (
      !pendingRun ||
      pendingRun.periodStart !== period.periodStart ||
      pendingRun.periodEnd !== period.periodEnd
    ) {
      pendingRun = { ...period, key: crypto.randomUUID() }
    }
    try {
      // 201 응답의 스냅샷을 바로 쓴다. 본문이 없을 때만 최신 분석을 다시 읽는다.
      const created = (await createAnalysis(period, pendingRun.key)) ?? (await getLatestAnalysis())
      // 분석을 손에 넣었을 때만 키를 지운다. 못 읽었으면 키를 남겨 두고,
      // 다시 누르면 같은 키로 보내 서버가 이미 만든 분석을 돌려주게 한다(분석이 두 번 생기지 않는다).
      if (created) {
        pendingRun = null
        analysis.value = created
        error.value = null
      } else {
        runError.value = { message: '분석 결과를 불러오지 못했어요. 다시 눌러 주세요.' }
      }
    } catch (e) {
      const err = toApiError(e)
      // 서버가 분명히 거절했으면(4xx) 다음에는 새 키로 보낸다. 응답이 끊겼거나 서버 오류면 같은 키를 쓴다.
      if (err.status >= 400 && err.status < 500) pendingRun = null
      if (err.status === 403) {
        router.push('/')
        return
      }
      runError.value = err
    } finally {
      running.value = false
    }
  }

  // 4분면이 비었을 때 권하는 "최근 30일로 다시 분석": 기간을 바꾸고 바로 분석한다.
  async function runWideAnalysis() {
    if (running.value) return
    selectedPeriod.value = defaultPeriod(WIDE_PERIOD_DAYS)
    await runAnalysis()
  }

  onMounted(load)
  // 이 화면은 keep-alive 가 아니라 라우트로 돌아오면 다시 만들어져 onMounted 의 load 가 읽는다.
  // 그래서 여기서는 같은 화면을 열어 둔 채 탭을 떠났다 돌아오는 경우만 맡는다.
  useRefetchOnVisible({ refetch: refresh, isBusy: () => loading.value || running.value })

  return {
    analysis,
    loading,
    loaded,
    error,
    hasRecords,
    running,
    runError,
    selectedPeriod,
    periodError,
    load,
    refresh,
    runAnalysis,
    runWideAnalysis,
  }
}
