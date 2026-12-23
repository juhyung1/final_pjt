import type {
  CoverCheck,
  CoverClaim,
  CoverFollowUp,
  CoverMissing,
  CoverSuggestion,
} from '@/types/cover'
import type { HelperRef } from '@/types/posting'

// 자소서 첨삭(형광펜, 처음과 비교, 버전 기록)의 순수 계산. 화면 상태는 useCoverReviewFlow 가 맡는다.

/** 서버가 받는 글 길이 상한(기존 반영 로직과 같은 값). */
export const COVER_TEXT_MAX = 3000

/** 첨삭이 짚은 것 하나: 고칠 제안(suggestion) 또는 근거 부족(claim) */
export interface ReviewItem {
  id: string
  kind: 'suggestion' | 'claim'
  quote: string
  /** 제안이 바꿀 글. 근거 부족이면 빈 문자열 */
  replacement: string
  reason: string
  experiences: HelperRef[]
}

/** 제안과 근거 부족을 처음 글에 나온 순서로 한 줄로 세운다. 글에서 찾을 수 없는 것은 뒤로 보낸다. */
export function reviewItems(
  text: string,
  suggestions: readonly CoverSuggestion[],
  claims: readonly CoverClaim[],
): ReviewItem[] {
  const items: ReviewItem[] = [
    ...suggestions.map((s, i) => ({
      id: `s${i}`,
      kind: 'suggestion' as const,
      quote: s.quote,
      replacement: s.text,
      reason: '',
      experiences: [],
    })),
    ...claims.map((c, i) => ({
      id: `c${i}`,
      kind: 'claim' as const,
      quote: c.quote,
      replacement: '',
      reason: c.reason,
      experiences: c.experiences,
    })),
  ]
  const at = (item: ReviewItem) => {
    const index = item.quote ? text.indexOf(item.quote) : -1
    return index < 0 ? Infinity : index
  }
  return items
    .map((item) => ({ item, start: at(item) }))
    .sort((x, y) => (x.start === y.start ? 0 : x.start - y.start))
    .map(({ item }) => item)
}

export type MarkTone = 'suggestion' | 'claim' | 'applied'

export interface TextMark {
  id: string
  tone: MarkTone
  quote: string
}

export interface TextSegment {
  text: string
  /** 이 조각을 덮는 표시. 앞에 있는 것의 색으로 칠한다. 비면 일반 글 */
  marks: TextMark[]
}

const TONE_ORDER: Record<MarkTone, number> = { suggestion: 0, claim: 1, applied: 2 }

/**
 * 글을 형광펜 조각으로 나눈다. 표시마다 인용이 처음 나오는 한 곳만 칠하고, 겹친 곳은 두 표시를 모두 가진 조각이 된다
 * (고칠 제안과 근거 부족이 같은 문장을 짚는 일이 흔해서 한쪽을 버리지 않는다).
 */
export function splitMarks(text: string, marks: readonly TextMark[]): TextSegment[] {
  const placed = marks
    .filter((m) => m.quote && text.includes(m.quote))
    .map((mark) => ({ mark, start: text.indexOf(mark.quote) }))
    .map((p) => ({ ...p, end: p.start + p.mark.quote.length }))
  const cuts = [...new Set([0, text.length, ...placed.flatMap((p) => [p.start, p.end])])].sort(
    (x, y) => x - y,
  )
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i]!
    return {
      text: text.slice(start, end),
      marks: placed
        .filter((p) => p.start <= start && p.end >= end)
        .map((p) => p.mark)
        .sort((x, y) => TONE_ORDER[x.tone] - TONE_ORDER[y.tone]),
    }
  })
}

/** 첨삭이 알려 준 빠진 요구 중 지금 글에도 없는 것. 필수·우대만 최대 5개. */
export function missingInText(missing: readonly CoverMissing[], text: string): CoverMissing[] {
  const lower = text.toLowerCase()
  return missing
    .filter((m) => m.requirementType === 'REQUIRED' || m.requirementType === 'PREFERRED')
    .filter((m) => m.name && !lower.includes(m.name.toLowerCase()))
    .sort(
      (x, y) => Number(y.requirementType === 'REQUIRED') - Number(x.requirementType === 'REQUIRED'),
    )
    .slice(0, 5)
}

/** 보완 질문 중 답을 적은 것만 요청 모양으로 모은다. 질문이 없는(이미 글에 있는) 항목의 답은 보내지 않는다. */
export function followUps(
  checks: readonly CoverCheck[],
  answers: Readonly<Record<string, string>>,
): CoverFollowUp[] {
  return checks.flatMap(({ key, question }) => {
    const answer = answers[key]?.trim()
    return question && answer ? [{ key, question, answer }] : []
  })
}

export type ApplyResult =
  { ok: true; text: string } | { ok: false; reason: 'not-found' | 'empty' | 'too-long' }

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
  /** 이 버전을 남길 때 이미 반영된 제안(id). 버전을 되돌릴 때 함께 복원해 같은 제안이 다시 적용되지 않게 한다 */
  applied: string[]
}

/** 같은 글이 바로 앞 버전과 같으면 새 버전을 만들지 않는다. */
export function pushVersion(
  versions: readonly CoverVersion[],
  label: string,
  text: string,
  applied: readonly string[] = [],
): CoverVersion[] {
  if (versions[versions.length - 1]?.text === text) return [...versions]
  const id = (versions[versions.length - 1]?.id ?? 0) + 1
  return [...versions, { id, label, text, applied: [...applied] }]
}
