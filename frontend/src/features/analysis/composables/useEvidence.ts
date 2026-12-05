import { computed, ref, watch, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { getEvidence, holdQuestion } from '@/api/analyses'
import { toApiError } from '@/api/http'
import type { ApiError } from '@/types/api'
import type { EvidenceItem } from '@/types/analysis'

/**
 * 한 직무의 근거 목록(S-11)을 읽는다. 분석이나 직무가 바뀌면 이전 근거를 바로 지우고 다시 읽는다.
 * 이전 요청의 응답이 늦게 도착해도 무시한다(requestSeq). 403 이면 홈으로 보낸다.
 */
export function useEvidence(
  analysisId: () => number,
  jobRoleId: () => number,
  holdReason: () => string | null,
) {
  const router = useRouter()
  const items: Ref<EvidenceItem[]> = ref([])
  const nextQuestions = ref<string[]>([])
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  // 근거 API 가 다음 질문을 주면 그것을, 없으면 보류 이유에 맞춘 기본 질문을 보여 준다.
  const questions = computed(() => {
    if (nextQuestions.value.length) return nextQuestions.value
    const fallback = holdQuestion(holdReason())
    return fallback ? [fallback] : []
  })

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    // 다른 직무·분석으로 바뀌면 이전 근거를 바로 지운다. 그래야 다른 직무의 근거가 잠깐 보이지 않는다.
    items.value = []
    nextQuestions.value = []
    try {
      const data = await getEvidence(analysisId(), jobRoleId())
      if (seq !== requestSeq) return
      items.value = data.items
      nextQuestions.value = data.nextQuestions
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(() => [analysisId(), jobRoleId()], load, { immediate: true })

  return { items, questions, loading, error, load }
}
