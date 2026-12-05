import { onBeforeUnmount, ref, watch } from 'vue'
import { searchSkills } from '@/api/postings'
import type { Skill } from '@/types/posting'

const DEBOUNCE_MS = 250

/**
 * 기술 검색 칸의 상태. 입력을 멈추면(250ms) GET /skills?keyword= 로 찾는다.
 * requestSeq 로 늦게 온 옛 응답은 버린다. 입력을 지우면 결과와 안내를 모두 지운다.
 */
export function useSkillSearch() {
  const query = ref('')
  const results = ref<Skill[]>([])
  const loading = ref(false)
  const failed = ref(false)
  const searched = ref(false)

  let timer: ReturnType<typeof setTimeout> | undefined
  let requestSeq = 0

  async function search(keyword: string) {
    const seq = ++requestSeq
    loading.value = true
    failed.value = false
    try {
      const rows = await searchSkills(keyword)
      if (seq !== requestSeq) return
      results.value = rows
      searched.value = true
    } catch {
      if (seq !== requestSeq) return
      results.value = []
      failed.value = true
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(query, (value) => {
    clearTimeout(timer)
    const keyword = value.trim()
    if (!keyword) {
      requestSeq++
      results.value = []
      searched.value = false
      failed.value = false
      loading.value = false
      return
    }
    timer = setTimeout(() => search(keyword), DEBOUNCE_MS)
  })

  onBeforeUnmount(() => clearTimeout(timer))

  return { query, results, loading, failed, searched }
}
