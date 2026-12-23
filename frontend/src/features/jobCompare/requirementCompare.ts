import type { RequirementStats } from '@/types/posting'

/** 두 직무의 같은 역량 한 줄. a·b 는 그 역량을 요구하는 공고 비율(%). */
export interface CompareRow {
  competencyId: number
  name: string
  a: number
  b: number
  aCount: number
  bCount: number
}

function mergeRows(a: RequirementStats, b: RequirementStats): CompareRow[] {
  const rows = new Map<number, CompareRow>()
  const rowOf = (id: number, name: string) => {
    const row = rows.get(id) ?? { competencyId: id, name, a: 0, b: 0, aCount: 0, bCount: 0 }
    rows.set(id, row)
    return row
  }
  for (const item of a.items) {
    const row = rowOf(item.competencyId, item.name)
    row.a = item.ratio
    row.aCount = item.postingCount
  }
  for (const item of b.items) {
    const row = rowOf(item.competencyId, item.name)
    row.b = item.ratio
    row.bCount = item.postingCount
  }
  return [...rows.values()]
}

/** 레이더 축: 어느 한쪽에서라도 많이 요구하는 역량 순으로 max 개. */
export function radarRows(a: RequirementStats, b: RequirementStats, max = 6): CompareRow[] {
  return mergeRows(a, b)
    .sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b) || x.competencyId - y.competencyId)
    .slice(0, max)
}

/** "차이 한눈에": 비율 차이가 큰 순으로 max 개. 차이가 없는 역량은 뺀다. */
export function differenceRows(a: RequirementStats, b: RequirementStats, max = 5): CompareRow[] {
  return mergeRows(a, b)
    .filter((row) => row.a !== row.b)
    .sort((x, y) => Math.abs(y.a - y.b) - Math.abs(x.a - x.b) || x.competencyId - y.competencyId)
    .slice(0, max)
}
