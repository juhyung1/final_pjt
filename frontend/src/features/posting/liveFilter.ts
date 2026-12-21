// S-19 실시간 공공기관 탭의 필터(12/21 QA: 등록 공고와 같은 화면 짜임). 서버가 목록을 한 번에 주므로 화면에서 거른다.
// 이 파일은 node 테스트(tests/live-posting-filter.test.mjs)가 직접 읽으므로 타입 import 만 쓴다.
import type { LivePosting } from '@/types/posting'

export type LiveFilterKey = 'hireTypes' | 'regions'

export interface LiveFilterOption {
  value: string
  /** 받은 목록에서 이 값을 가진 공고 수 */
  count: number
}

export interface LiveFilterSelection {
  hireTypes: string[]
  regions: string[]
  /** 켜면 마감일이 없는(endDate null, 상시채용) 공고만 남긴다 */
  alwaysOpen?: boolean
}

/**
 * 받은 공고에서 고를 수 있는 값. 공고 수가 많은 순, 같으면 가나다순이다.
 * 이미 고른 값이 새 목록에 없으면(키워드를 바꾼 경우) 0건으로 남겨 풀 수 있게 한다.
 */
export function liveFilterOptions(
  items: LivePosting[],
  key: LiveFilterKey,
  selected: string[] = [],
): LiveFilterOption[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    for (const value of new Set(item[key])) {
      if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
  }
  for (const value of selected) if (!counts.has(value)) counts.set(value, 0)
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'ko'))
}

/** 한 칸 안에서 여러 값을 고르면 그중 하나라도 맞으면(OR), 고용 형태·지역·상시채용은 모두 맞아야(AND) 남긴다. */
export function filterLivePostings(items: LivePosting[], selection: LiveFilterSelection): LivePosting[] {
  const matches = (values: string[], picked: string[]) =>
    picked.length === 0 || picked.some((value) => values.includes(value))
  return items.filter(
    (item) =>
      matches(item.hireTypes, selection.hireTypes) &&
      matches(item.regions, selection.regions) &&
      (!selection.alwaysOpen || !item.endDate),
  )
}
