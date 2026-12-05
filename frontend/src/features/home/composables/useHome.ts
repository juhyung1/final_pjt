import { computed, onMounted, ref } from 'vue'
import { toApiError } from '@/api/http'
import { getHome } from '@/api/home'
import type { ApiError } from '@/types/api'
import type { Home } from '@/types/home'

/**
 * S-05 홈. GET /home 한 번으로 안내 문구, 최근 기록 3건, 시작 전 실험, 회고할 실험, 저장 공고 3건을 받는다.
 * 응답 모양은 백엔드 HomeResponse 이고 api/home.ts 의 normalizeHome 이 화면 모양으로 바꾼다.
 * 회원 전용이라 비회원은 라우터(meta.auth)가 로그인으로 보낸다. 홈이라 403 이어도 다른 곳으로 보내지 않고 오류만 보여 준다.
 */
export function useHome() {
  const home = ref<Home | null>(null)
  const loading = ref(false)
  const error = ref<ApiError | null>(null)

  // 번호표: 다시 불러오는 동안 먼저 보낸 요청의 응답은 버린다.
  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const data = await getHome()
      if (seq !== requestSeq) return
      home.value = data
    } catch (e) {
      if (seq !== requestSeq) return
      home.value = null
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  onMounted(load)

  const hasNotices = computed(() => (home.value?.notices.length ?? 0) > 0)

  return { home, loading, error, hasNotices, load }
}
