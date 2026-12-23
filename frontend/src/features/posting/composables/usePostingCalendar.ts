import { computed, ref, watch, type Ref } from 'vue'
import { seoulToday } from '@/api/challengeStreak'
import { toApiError } from '@/api/http'
import { listPostings } from '@/api/postings'
import { clampMonth, shiftMonth } from '@/utils/calendar'
import type { ApiError } from '@/types/api'
import type { CalendarMark } from '@/types/common'
import type { Posting } from '@/types/posting'

const PAGE_SIZE = 50
const MAX_PAGES = 4 // 서버에 기간 조건이 없어 마감 임박순으로 최대 200건까지만 받아 달에 나눈다((B) 백엔드 추가 필요)

/** 마감일(YYYY-MM-DD)별로 공고를 묶는다. 상시 채용(마감일 없음)은 달력에 올리지 않는다. */
export function groupByDeadline<T extends { expiresAt: string | null }>(
  items: T[],
): Record<string, T[]> {
  const groups: Record<string, T[]> = {}
  for (const p of items) {
    const date = p.expiresAt?.slice(0, 10)
    if (date) (groups[date] ??= []).push(p)
  }
  return groups
}

/**
 * S-19 달력으로 보기. 검색어에 맞는 공고(마감 포함)를 마감 임박순으로 받아 마감일별로 묶는다.
 * 달 이동·날짜 선택은 화면 안 상태다(주소에는 view=calendar 와 검색어만 둔다).
 */
export function usePostingCalendar(keyword: Ref<string>, active: Ref<boolean>) {
  const today = seoulToday()
  const minMonth = today.slice(0, 7) // 지난달로는 가지 않는다(Asia/Seoul 기준 이번 달부터)
  const month = ref(minMonth)
  const selected = ref(today)
  const items = ref<Posting[]>([])
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref<ApiError | null>(null)

  const groups = computed(() => groupByDeadline(items.value))
  const marks = computed<Record<string, CalendarMark[]>>(() =>
    Object.fromEntries(
      Object.entries(groups.value).map(([date, list]) => [
        date,
        [{ text: `마감 ${list.length}건`, tone: 'danger' as const }],
      ]),
    ),
  )
  const selectedItems = computed(() => groups.value[selected.value] ?? [])

  function move(delta: number) {
    const next = clampMonth(shiftMonth(month.value, delta), minMonth)
    if (next === month.value) return
    month.value = next
    selected.value = `${next}-01`
  }

  let requestSeq = 0
  async function load() {
    const seq = ++requestSeq
    loading.value = true
    error.value = null
    try {
      const all: Posting[] = []
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const data = await listPostings({
          keyword: keyword.value,
          includeExpired: true,
          page,
          size: PAGE_SIZE,
        })
        all.push(...data.content)
        if ((page + 1) * PAGE_SIZE >= data.totalElements) break
      }
      if (seq !== requestSeq) return
      items.value = all
      loaded.value = true
    } catch (e) {
      if (seq !== requestSeq) return
      error.value = toApiError(e)
    } finally {
      if (seq === requestSeq) loading.value = false
    }
  }

  watch(
    () => (active.value ? keyword.value : null),
    (key) => {
      if (key !== null) load()
    },
    { immediate: true },
  )

  return { month, minMonth, selected, loading, loaded, error, marks, selectedItems, move, load }
}
