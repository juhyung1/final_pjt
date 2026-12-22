import { computed, ref, type Ref } from 'vue'
import { todayText } from '@/api/postings'
import { shiftMonth } from '@/utils/calendar'
import type { CalendarMark } from '@/types/common'
import type { LivePosting } from '@/types/posting'
import { groupByDeadline } from './usePostingCalendar'

/**
 * 실시간 공공기관 탭의 "달력으로 보기". 서버가 목록을 한 번에 주므로 받은 목록(검색어만 적용)을 마감일별로 묶는다.
 * 달 이동·날짜 선택은 화면 안 상태다(등록 공고 달력과 같다). 상시채용은 달력에 올리지 않는다.
 */
export function useLivePostingCalendar(items: Ref<LivePosting[]>) {
  const month = ref(todayText().slice(0, 7))
  const selected = ref(todayText())

  const groups = computed(() =>
    groupByDeadline(
      items.value.map((p) => ({
        id: p.id,
        company: p.institution,
        title: p.title,
        expiresAt: p.endDate,
      })),
    ),
  )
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
    month.value = shiftMonth(month.value, delta)
    selected.value = `${month.value}-01`
  }

  return { month, selected, marks, selectedItems, move }
}
