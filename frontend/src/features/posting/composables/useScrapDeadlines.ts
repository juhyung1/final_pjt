import { computed, ref } from 'vue'
import { toApiError } from '@/api/http'
import { listScraps } from '@/api/scraps'
import type { Scrap } from '@/types/posting'

/**
 * S-21 오른쪽 작은 달력. 목록은 20개씩 나뉘므로 저장한 공고를 모두 받아 마감일별로 묶는다.
 * 못 받으면 failed 만 알리고 목록은 그대로 쓴다.
 */
export function useScrapDeadlines() {
  const scraps = ref<Scrap[]>([])
  const failed = ref(false)
  let seq = 0

  const byDate = computed(() => {
    const result: Record<string, Scrap[]> = {}
    for (const item of scraps.value) {
      if (item.expiresAt) (result[item.expiresAt.slice(0, 10)] ??= []).push(item)
    }
    return result
  })

  async function load() {
    const mySeq = ++seq
    failed.value = false
    try {
      const found: Scrap[] = []
      for (let page = 0; ; page++) {
        const data = await listScraps(page)
        if (mySeq !== seq) return
        found.push(...data.content)
        if (!data.content.length || found.length >= (data.totalElements ?? 0)) break
      }
      scraps.value = found
    } catch (e) {
      // 읽은 오류로 표시한다. 그대로 두면 공통 "일시적인 오류" 토스트가 떠서 목록의 "다시 시도" 토스트를 덮는다.
      toApiError(e)
      if (mySeq === seq) failed.value = true
    }
  }

  return { byDate, failed, load }
}
