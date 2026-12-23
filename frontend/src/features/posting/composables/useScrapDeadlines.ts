import { computed, ref } from 'vue'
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
    } catch {
      if (mySeq === seq) failed.value = true
    }
  }

  return { byDate, failed, load }
}
