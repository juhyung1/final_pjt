// 챌린지 기간 필터와 기간 칩 문구. 서버가 전체를 period 와 함께 주므로 화면에서 거른다.
import type { ChallengePeriod } from '@/types/challenge'

/** 주소 쿼리(?period=)에 남기는 값. 전체는 빈 문자열(쿼리 없음) */
export type PeriodFilter = '' | 'ongoing' | 'upcoming' | 'ended'

export const PERIOD_TABS: { value: PeriodFilter; label: string }[] = [
  { value: '', label: '전체' },
  { value: 'ongoing', label: '진행 중' },
  { value: 'upcoming', label: '예정' },
  { value: 'ended', label: '지난' },
]

const PERIOD_OF: Record<Exclude<PeriodFilter, ''>, ChallengePeriod> = {
  ongoing: 'ONGOING',
  upcoming: 'UPCOMING',
  ended: 'ENDED',
}

interface PeriodChip {
  label: string
  tone: 'primary' | 'notice' | 'neutral'
}

/** 카드·상세의 기간 칩. 필터 이름과 같은 말을 쓴다. 모르는 기간 값은 칩이 없다 */
export const PERIOD_CHIPS: Record<string, PeriodChip | undefined> = {
  ONGOING: { label: '진행 중', tone: 'primary' },
  UPCOMING: { label: '예정', tone: 'notice' },
  ENDED: { label: '지난 챌린지', tone: 'neutral' },
}

const EMPTY_MESSAGES: Record<PeriodFilter, string> = {
  '': '챌린지가 없어요.',
  ongoing: '진행 중인 챌린지가 없어요.',
  upcoming: '예정인 챌린지가 없어요.',
  ended: '지난 챌린지가 없어요.',
}

export const emptyMessageOf = (filter: PeriodFilter): string => EMPTY_MESSAGES[filter]

/** 주소 값 → 필터. 모르는 값은 전체로 본다 */
export function periodFilterOf(value: unknown): PeriodFilter {
  return PERIOD_TABS.find((tab) => tab.value === value)?.value ?? ''
}

/** 고른 기간만 남긴다. 순서는 서버가 준 그대로다 */
export function filterByPeriod<T extends { period: string }>(
  items: T[],
  filter: PeriodFilter,
): T[] {
  if (filter === '') return items
  return items.filter((item) => item.period === PERIOD_OF[filter])
}

/** 필터 칸에 붙일 건수 */
export function periodCounts(items: { period: string }[]): Record<PeriodFilter, number> {
  return {
    '': items.length,
    ongoing: filterByPeriod(items, 'ongoing').length,
    upcoming: filterByPeriod(items, 'upcoming').length,
    ended: filterByPeriod(items, 'ended').length,
  }
}
