// 최근 검색어(검색창 포커스 때 보이는 목록)의 순수 계산. 저장소 읽기·쓰기는 composables/useRecentSearches.ts 가 맡는다.
export const RECENT_MAX = 5

/** 저장된 문자열(JSON)을 검색어 배열로 읽는다. 깨졌거나 형식이 다르면 빈 배열이다. */
export function parseRecent(raw: string | null): string[] {
  if (!raw) return []
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value
      .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      .slice(0, RECENT_MAX)
  } catch {
    return []
  }
}

/** 새 검색어를 맨 앞에 넣는다. 앞뒤 공백을 지우고, 이미 있으면(대소문자 무시) 앞으로 옮기고, 5개를 넘으면 오래된 것부터 버린다. */
export function addRecent(list: string[], term: string): string[] {
  const clean = term.trim()
  if (!clean) return list
  const lower = clean.toLowerCase()
  return [clean, ...list.filter((item) => item.toLowerCase() !== lower)].slice(0, RECENT_MAX)
}

export function removeRecent(list: string[], term: string): string[] {
  return list.filter((item) => item !== term)
}
