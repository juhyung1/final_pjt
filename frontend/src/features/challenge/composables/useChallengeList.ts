import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { listChallenges } from '@/api/challenges'
import { normalizeSummary } from '@/api/challengeView'
import { toApiError } from '@/api/http'
import type { ApiError } from '@/types/api'
import type { ChallengeSummary } from '@/types/challenge'

/**
 * S-26 챌린지 목록의 상태. GET /challenges 가 진행 중 → 시작 전 → 끝남 순으로 정렬해서 주므로 화면은 순서를 바꾸지 않는다.
 * 회원 전용이라 비회원은 라우터가 로그인 화면으로 보낸다. 403 이면 홈으로 보낸다.
 */
export function useChallengeList() {
  const router = useRouter()

  const items = ref<ChallengeSummary[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await listChallenges()
      if (seq !== requestSeq) return
      items.value = data.map(normalizeSummary)
      loaded.value = true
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

  load()

  return { items, loading, loaded, error, load }
}
