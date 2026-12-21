import type { CoverSuggestion } from '@/types/cover'

// 자소서 첨삭 3단계(형광펜 제안 → 전·후 비교 → 마무리)의 순수 계산. 화면 상태는 useCoverReviewFlow 가 맡는다.

/** 서버가 받는 글 길이 상한(기존 반영 로직과 같은 값). */
export const COVER_TEXT_MAX = 3000

export type SuggestionState = 'highlighted' | 'missing' | 'overlap' | 'applied' | 'dismissed'

export interface HighlightPart {
  text: string
  /** 이 조각이 가리키는 제안 번호. 일반 글이면 null */
  index: number | null
}

export interface HighlightResult {
  parts: HighlightPart[]
  /** 제안마다의 상태(suggestions 와 같은 순서) */
  states: SuggestionState[]
}

/**
 * 본문에서 각 제안의 인용(quote)이 처음 나오는 곳을 찾아 조각으로 나눈다.
 * - 이미 반영(applied)·무시(dismissed)한 제안, 인용이 없는 제안은 칠하지 않는다.
 * - 본문에 인용이 없으면 missing, 먼저 칠한 다른 제안과 겹치면 overlap 이다.
 */
export function splitHighlights(
  text: string,
  suggestions: readonly CoverSuggestion[],
  applied: readonly number[],
  dismissed: readonly number[],
): HighlightResult {
  const states: SuggestionState[] = suggestions.map((s, i) => {
    if (applied.includes(i)) return 'applied'
    if (dismissed.includes(i)) return 'dismissed'
    return s.quote && text.includes(s.quote) ? 'highlighted' : 'missing'
  })
  const found = suggestions
    .map((s, i) => ({ i, start: states[i] === 'highlighted' ? text.indexOf(s.quote) : -1, s }))
    .filter((f) => f.start >= 0)
    .sort((x, y) => x.start - y.start || x.i - y.i)
  const parts: HighlightPart[] = []
  let cursor = 0
  for (const f of found) {
    if (f.start < cursor) {
      states[f.i] = 'overlap'
      continue
    }
    if (f.start > cursor) parts.push({ text: text.slice(cursor, f.start), index: null })
    parts.push({ text: f.s.quote, index: f.i })
    cursor = f.start + f.s.quote.length
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), index: null })
  return { parts, states }
}

export type ApplyResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'not-found' | 'empty' | 'too-long' }

/** 글에서 인용이 처음 나오는 한 곳만 제안 글로 바꾼다. 본문이 바뀌어 인용이 없으면 실패한다. */
export function applyFirstQuote(text: string, quote: string, replacement: string): ApplyResult {
  if (!quote || !replacement) return { ok: false, reason: 'empty' }
  const at = text.indexOf(quote)
  if (at < 0) return { ok: false, reason: 'not-found' }
  const next = text.slice(0, at) + replacement + text.slice(at + quote.length)
  if (Array.from(next).length > COVER_TEXT_MAX) return { ok: false, reason: 'too-long' }
  return { ok: true, text: next }
}

export const APPLY_FAIL_MESSAGE: Record<Extract<ApplyResult, { ok: false }>['reason'], string> = {
  'not-found': '본문이 바뀌어서 적용할 수 없어요.',
  empty: '바꿀 문장이 없는 제안이에요.',
  'too-long': '적용하면 글이 3000자를 넘어서 적용할 수 없어요.',
}

export interface CharCount {
  /** 공백·줄바꿈을 포함한 글자 수 */
  withSpaces: number
  /** 공백·줄바꿈을 뺀 글자 수 */
  withoutSpaces: number
}

/** 한국 자소서 사이트처럼 공백 포함/제외 글자 수를 센다. 이모지 같은 두 칸 문자도 한 글자로 센다. */
export function countChars(text: string): CharCount {
  return {
    withSpaces: Array.from(text).length,
    withoutSpaces: Array.from(text.replace(/\s/g, '')).length,
  }
}

/** 제한을 넘었는지(공백 포함 기준: 입력 칸 글자 수 표시와 같은 기준). limit 이 0 이하면 제한 없음. */
export function isOverLimit(text: string, limit: number): boolean {
  return limit > 0 && countChars(text).withSpaces > limit
}

export interface CoverVersion {
  id: number
  label: string
  text: string
  /** 이 버전을 남길 때 이미 반영된 제안 번호. 버전을 되돌릴 때 함께 복원해 같은 제안이 다시 적용되지 않게 한다 */
  applied: number[]
}

/** 같은 글이 바로 앞 버전과 같으면 새 버전을 만들지 않는다. */
export function pushVersion(
  versions: readonly CoverVersion[],
  label: string,
  text: string,
  applied: readonly number[] = [],
): CoverVersion[] {
  if (versions[versions.length - 1]?.text === text) return [...versions]
  const id = (versions[versions.length - 1]?.id ?? 0) + 1
  return [...versions, { id, label, text, applied: [...applied] }]
}

/** 쓰던 글이 임시저장에 실제로 보관되는지. 로그인했고 알림으로 연 작업(aiJobId)이 아닐 때만 true. */
export function canPersistCover(loggedIn: boolean, aiJobId: string): boolean {
  return loggedIn && aiJobId === ''
}

/** 최종본 저장을 눌렀을 때 보여 줄 안내. 보관할 곳이 없으면 저장했다고 말하지 않고 복사를 권한다. */
export function saveOutcome(canSave: boolean): { saved: boolean; title: string; description: string } {
  return canSave
    ? { saved: true, title: '최종본을 저장했어요', description: '입력 칸에 임시저장돼요.' }
    : { saved: false, title: '저장할 수 없어요', description: '복사해서 보관해 주세요.' }
}
