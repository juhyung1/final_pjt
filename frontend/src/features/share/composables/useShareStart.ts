import { nextTick, ref, watch } from 'vue'
import { getLatestAnalysis } from '@/api/analyses'
import { toApiError } from '@/api/http'
import { useToast } from '@/features/notification/composables/useToast'
import type { Analysis } from '@/types/analysis'

/** 공유 관리의 "새 링크": 최근 직무 분석을 읽어 만들기 창을 연다. 분석이 없으면 분석하러 가라고 안내한다. */
export function useShareStart(onClosed: () => void) {
  const analysis = ref<Analysis | null>(null)
  const open = ref(false)
  const loading = ref(false)
  const needsAnalysis = ref(false)
  const { showToast } = useToast()

  async function start() {
    if (loading.value) return
    loading.value = true
    needsAnalysis.value = false
    try {
      analysis.value = await getLatestAnalysis()
      needsAnalysis.value = !analysis.value
      // 만들기 창은 "닫힘 → 열림"으로 바뀔 때 직무를 고르고 초기화한다. 창이 먼저 그려진 뒤에 연다.
      await nextTick()
      open.value = analysis.value !== null
    } catch (e) {
      showToast({ title: '분석을 불러오지 못했어요', description: toApiError(e).message })
    } finally {
      loading.value = false
    }
  }

  // 만든 링크가 목록에 바로 보이게, 창을 닫으면 목록을 둔 채 새로 받는다
  watch(open, (isOpen) => {
    if (!isOpen) onClosed()
  })

  return { analysis, open, loading, needsAnalysis, start }
}
