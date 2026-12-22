// S-19 실시간 공공기관 탭의 필터(12/21 QA: 등록 공고와 같은 화면 짜임). 서버가 목록을 한 번에 주므로 화면에서 거른다.
// 이 파일은 node 테스트(tests/live-posting-filter.test.mjs)가 직접 읽으므로 타입 import 만 쓴다.
import type { LivePosting, LiveSort } from '@/types/posting'
import type { ConditionChip } from './postingView'

export type LiveFilterKey = 'hireTypes' | 'regions'

/** 실시간 탭의 정렬. 추천순은 공공데이터에 비교할 값이 없어 두지 않는다. */
export const LIVE_SORT_OPTIONS: { value: LiveSort; label: string }[] = [
  { value: 'deadline', label: '마감 임박순' },
  { value: 'latest', label: '최신순' },
]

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

// 채용 사이트에서 흔히 쓰는 지역 순서(수도권 → 광역시 → 도). 건수순이면 검색할 때마다 자리가 바뀌어 찾기 어렵다.
const REGION_ORDER =
  '서울 경기 인천 부산 대구 광주 대전 울산 세종 강원 충북 충남 전북 전남 경북 경남 제주 해외'.split(
    ' ',
  )

/** 지역 옵션을 늘 같은 순서로 놓는다. 목록에 없는 이름은 뒤에 원래 순서대로 둔다. */
export function sortRegionOptions(options: LiveFilterOption[]): LiveFilterOption[] {
  const rank = (value: string) => {
    const index = REGION_ORDER.findIndex((name) => value.startsWith(name))
    return index < 0 ? REGION_ORDER.length : index
  }
  return [...options].sort((a, b) => rank(a.value) - rank(b.value))
}

/** 한 칸 안에서 여러 값을 고르면 그중 하나라도 맞으면(OR), 고용 형태·지역·상시채용은 모두 맞아야(AND) 남긴다. */
export function filterLivePostings(
  items: LivePosting[],
  selection: LiveFilterSelection,
): LivePosting[] {
  const matches = (values: string[], picked: string[]) =>
    picked.length === 0 || picked.some((value) => values.includes(value))
  return items.filter(
    (item) =>
      matches(item.hireTypes, selection.hireTypes) &&
      matches(item.regions, selection.regions) &&
      (!selection.alwaysOpen || !item.endDate),
  )
}

/** 서버가 마감 임박순(상시채용은 뒤)으로 준다. 최신은 공고 시작일이 늦은 것부터이고, 시작일이 없으면 뒤에 둔다. */
export function sortLivePostings(items: LivePosting[], sort: LiveSort): LivePosting[] {
  if (sort !== 'latest') return items
  return [...items].sort(
    (a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? '') || b.id - a.id,
  )
}

export interface LiveConditions extends LiveFilterSelection {
  keyword: string
}

/** 결과 머리의 "적용한 조건" 칩. 정렬은 조건이 아니라 넣지 않는다(등록 공고와 같다). */
export function liveConditionChips(conditions: LiveConditions): ConditionChip[] {
  const chips: ConditionChip[] = []
  if (conditions.keyword) chips.push({ key: 'keyword', text: `"${conditions.keyword}"` })
  for (const value of conditions.hireTypes) chips.push({ key: `hire:${value}`, text: value })
  for (const value of conditions.regions) chips.push({ key: `region:${value}`, text: value })
  if (conditions.alwaysOpen) chips.push({ key: 'always', text: '상시채용' })
  return chips
}

/** 칩 하나를 뺄 때 바꿀 조건. 모르는 key 는 null. */
export function liveChipRemoval(
  key: string,
  conditions: LiveConditions,
): Partial<{ keyword: string; hire: string[]; region: string[]; always: boolean }> | null {
  if (key === 'keyword') return { keyword: '' }
  if (key === 'always') return { always: false }
  if (key.startsWith('hire:'))
    return { hire: conditions.hireTypes.filter((v) => v !== key.slice('hire:'.length)) }
  if (key.startsWith('region:'))
    return { region: conditions.regions.filter((v) => v !== key.slice('region:'.length)) }
  return null
}
