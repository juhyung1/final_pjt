import { ref, watch } from 'vue'
import { toApiError } from '@/api/http'
import { listScraps } from '@/api/scraps'
import { useAuthStore } from '@/stores/auth'
import { scrapSignal } from '../scrapSignal'
import type { Scrap } from '@/types/posting'

/** 공고 검색 화면 "내 관심 공고" 블록에 보여 줄 개수(최근 저장 순) */
export const SCRAP_PREVIEW_COUNT = 5

/**
 * 공고 검색 화면(S-19) 필터 칸 위 "내 관심 공고" 블록의 상태(12/21 QA).
 * 회원일 때만 GET /scraps 첫 쪽을 받아 최근 저장한 몇 개와 전체 수를 둔다. 로그아웃하면 비운다.
 * 화면에 다시 들어올 때마다 새로 받으므로, 상세에서 저장하고 돌아오면 바로 보인다.
 */
export function useScrapPreview() {
  const auth = useAuthStore()
  const items = ref<Scrap[]>([])
  const total = ref(0)
  const isLoading = ref(false)
  const error = ref('')

  // 저장하고 바로 취소하면 요청이 겹친다. 늦게 온 앞 응답이 새 목록을 덮지 않게 마지막 것만 쓴다.
  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    if (!auth.isLoggedIn) {
      items.value = []
      total.value = 0
      isLoading.value = false
      return
    }
    isLoading.value = true
    error.value = ''
    try {
      const page = await listScraps(0)
      if (seq !== requestSeq) return
      items.value = page.content.slice(0, SCRAP_PREVIEW_COUNT)
      total.value = page.totalElements
    } catch (e) {
      if (seq === requestSeq) error.value = toApiError(e).message
    } finally {
      if (seq === requestSeq) isLoading.value = false
    }
  }

  watch(() => auth.isLoggedIn, load, { immediate: true })
  // 옆 카드의 책갈피로 저장·취소하면 바로 맞춘다
  watch(scrapSignal, load)

  return { items, total, isLoading, error, load }
}
