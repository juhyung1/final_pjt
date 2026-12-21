/** 자소서 화면에서 연 적 있는 공고 한 칸. 지원 공고 선택칸에 계속 남겨 두려고 기억한다. */
export interface CoverPostingRef {
  id: number
  label: string
}

/** 기억해 두는 공고 수. 넘으면 오래된 것부터 뺀다. */
export const MAX_RECENT_COVER_POSTINGS = 10

/** localStorage 에서 읽은 글을 목록으로. 깨졌거나 모양이 다르면 건너뛴다. */
export function parseCoverPostings(raw: string | null): CoverPostingRef[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value
      .filter(
        (v): v is CoverPostingRef =>
          typeof v === 'object' &&
          v !== null &&
          Number.isInteger((v as CoverPostingRef).id) &&
          typeof (v as CoverPostingRef).label === 'string' &&
          (v as CoverPostingRef).label.trim() !== '',
      )
      .slice(0, MAX_RECENT_COVER_POSTINGS)
  } catch {
    return []
  }
}

/** 공고를 맨 앞에 두고 같은 공고는 하나로 합친다. 이름이 비면 건드리지 않는다. */
export function addCoverPosting(
  list: CoverPostingRef[],
  entry: CoverPostingRef,
): CoverPostingRef[] {
  if (!entry.label.trim()) return list
  return [entry, ...list.filter((p) => p.id !== entry.id)].slice(0, MAX_RECENT_COVER_POSTINGS)
}

/** 기억해도 되는 공고만 돌려준다. 주소의 공고와 불러온 공고가 같을 때만(전환 중에는 이전 공고 이름이 남아 있다). */
export function rememberableCoverPosting(
  routeId: number,
  loadedId: number | null | undefined,
  label: string,
): CoverPostingRef | null {
  if (!Number.isInteger(routeId) || loadedId !== routeId || !label.trim()) return null
  return { id: routeId, label }
}

/** 선택칸에 보일 목록: 지금 공고 → 지원 현황·관심 공고 → 이전에 연 공고(겹치는 공고는 한 번만). */
export function coverPostingOptions(
  current: CoverPostingRef,
  choices: CoverPostingRef[],
  recent: CoverPostingRef[],
): CoverPostingRef[] {
  const seen = new Set<number>([current.id])
  const rest: CoverPostingRef[] = []
  for (const p of [...choices, ...recent]) {
    if (seen.has(p.id)) continue
    seen.add(p.id)
    rest.push(p)
  }
  return [current, ...rest]
}
