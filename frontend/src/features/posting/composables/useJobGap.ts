import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { toApiError } from '@/api/http'
import { getGap } from '@/api/postings'
import type { ApiError } from '@/types/api'
import type { Gap, GapItem } from '@/types/posting'
import { proposalQuery } from '@/utils/proposalQuery'

/**
 * S-22 경험 공백 분석의 상태. GET /postings/gap?jobRoleId= 로 이 직무 공고(마감 포함)가 요구하는 역량을
 * 내 기록에 근거가 없는 것(gaps)과 있는 것(evidenced)으로 나눠 받는다. 회원 전용이다.
 * 비회원은 라우터(meta.auth)가 로그인 화면으로 보내고, 그래도 401 이 오면 http.ts 가 로그인 화면으로 보낸다.
 */
export function useJobGap() {
  const route = useRoute()
  const router = useRouter()

  const id = computed(() => String(route.params.id))
  const gap = ref<Gap | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await getGap(id.value)
      if (seq !== requestSeq) return
      gap.value = data
    } catch (e) {
      if (seq !== requestSeq) return
      const err = toApiError(e)
      if (err.status === 403) {
        router.push('/')
        return
      }
      gap.value = null
      error.value = err
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    id,
    () => {
      if (route.name !== 'JobGap') return
      // 다른 직무로 바뀌면 이전 직무의 결과를 바로 지운다.
      gap.value = null
      load()
    },
    { immediate: true },
  )

  const isEmpty = computed(() => gap.value !== null && gap.value.postingCount === 0)

  // "이 역량 채우기": 실험 제안(S-12)에 직무와, 화면에 보여 줄 역량(competencyId·competencyName)을 넘긴다.
  // 제안 요청 API 는 직무만 받으므로 역량은 힌트일 뿐이다(utils/proposalQuery.ts).
  function fill(item: GapItem) {
    router.push({
      name: 'ExperimentProposal',
      query: proposalQuery(id.value, { id: item.competencyId, name: item.name }),
    })
  }

  return { id, gap, loading, error, isEmpty, load, fill }
}
