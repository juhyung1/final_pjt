import { ref, watch, type Ref } from 'vue'
import { toApiError } from '@/api/http'
import { deleteScrap } from '@/api/scraps'

/**
 * S-20 공고 상세의 "관심 공고 취소". 관심 공고 목록(S-21)의 삭제와 같은 DELETE /scraps/{id} 를 쓰고, 확인창을 한 번 거친다.
 * scrapId 는 지금 보는 공고의 관심 공고 id(저장 안 했으면 null)이고, 취소가 끝나면 onCancelled(그 id)로 알린다.
 * 관심 공고 한 건(저장 이유·메모)과 저장할 때 자동으로 넣은 마감 일정이 지워진다. 지원 상태·메모와 직접 만들거나 고친 일정은 남는다.
 */
export function useScrapCancel(
  scrapId: Ref<number | null>,
  onCancelled: (id: number) => void,
  /** 등록 공고가 아니면 지우는 API 를 넘긴다(실시간 공공기관 공고는 DELETE /live-scraps/{id}). */
  remove?: (id: number) => Promise<void>,
) {
  const isOpen = ref(false)
  const isCancelling = ref(false)
  const error = ref('')

  // 다른 공고로 바뀌거나 이미 취소되어 대상이 달라지면 열린 확인창을 닫는다.
  watch(scrapId, () => {
    if (!isCancelling.value) isOpen.value = false
  })

  function ask() {
    if (scrapId.value === null) return
    error.value = ''
    isOpen.value = true
  }

  async function confirm() {
    const target = scrapId.value
    if (isCancelling.value || target === null) return
    isCancelling.value = true
    error.value = ''
    try {
      if (remove) await remove(target)
      else await deleteScrap(target)
      isOpen.value = false
      onCancelled(target)
    } catch (e) {
      const err = toApiError(e)
      if (err.status === 404) {
        // 다른 곳에서 이미 지웠다. 저장 전 상태로 맞춘다.
        isOpen.value = false
        onCancelled(target)
      } else {
        error.value = err.message
      }
    } finally {
      isCancelling.value = false
    }
  }

  return { isOpen, isCancelling, error, ask, confirm }
}
