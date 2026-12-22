// 글 안에서 "중요 역량 이름"이 나오는 곳을 찾아 굵게 보일 조각으로 나눈다(v-html 을 쓰지 않으려고 조각 배열로 돌려 준다).
// 조각을 이어 붙이면 입력 글과 정확히 같다(공백·줄바꿈 포함). Vue 에 의존하지 않는다.
export interface TextPiece {
  text: string
  strong: boolean
}

export interface SplitOptions {
  /** 같은 이름은 글에서 처음 나온 곳만 굵게 한다. 기본값 false(모두 굵게). */
  firstOnly?: boolean
}

/** 이름이 한 글자 이하이면 일반 낱말과 겹치는 일이 많아 굵게 하지 않는다. */
const MIN_TERM_LENGTH = 2
const ALNUM = /[A-Za-z0-9]/
const SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/g

function escapeRegExp(value: string): string {
  return value.replace(SPECIAL_CHARS, '\\$&')
}

/**
 * 영문·숫자로 시작하거나 끝나는 이름은 그 바깥이 영문·숫자가 아닐 때만 맞는 것으로 본다("Java" 가 "JavaScript" 안에서 맞지 않게).
 * 한글 조사가 붙은 "Java를"은 한글이 영문·숫자가 아니라서 맞는다. "C++"·".NET" 처럼 기호로 끝나거나 시작하는 쪽은 경계를 두지 않는다.
 */
function termPattern(term: string): string {
  const before = ALNUM.test(term[0]) ? '(?<![A-Za-z0-9])' : ''
  const after = ALNUM.test(term[term.length - 1]) ? '(?![A-Za-z0-9])' : ''
  return `${before}${escapeRegExp(term)}${after}`
}

function cleanTerms(terms: string[]): string[] {
  const seen = new Set<string>()
  const kept: string[] = []
  for (const raw of terms) {
    const term = raw.trim()
    const key = term.toLowerCase()
    if (term.length < MIN_TERM_LENGTH || seen.has(key)) continue
    seen.add(key)
    kept.push(term)
  }
  // 긴 이름을 먼저 둔다: 정규식은 같은 자리에서 앞쪽 후보부터 시도하므로 "Spring Boot" 가 "Spring" 보다 먼저 맞는다.
  return kept.sort((a, b) => b.length - a.length)
}

function push(pieces: TextPiece[], text: string, strong: boolean) {
  if (!text) return
  const last = pieces[pieces.length - 1]
  if (last && last.strong === strong) last.text += text
  else pieces.push({ text, strong })
}

export function splitByTerms(
  text: string,
  terms: string[],
  { firstOnly = false }: SplitOptions = {},
): TextPiece[] {
  if (!text) return []
  const list = cleanTerms(terms)
  if (list.length === 0) return [{ text, strong: false }]

  const matcher = new RegExp(list.map(termPattern).join('|'), 'gi')
  const pieces: TextPiece[] = []
  const shown = new Set<string>()
  let cursor = 0
  for (const match of text.matchAll(matcher)) {
    const found = match[0]
    const start = match.index
    const key = found.toLowerCase()
    push(pieces, text.slice(cursor, start), false)
    push(pieces, found, !(firstOnly && shown.has(key)))
    shown.add(key)
    cursor = start + found.length
  }
  push(pieces, text.slice(cursor), false)
  return pieces
}

interface NamedItem {
  name?: string | null
  skillName?: string | null
  competencyName?: string | null
}

/** 요구 역량·AI 결과가 가진 이름들(기술명·역량명)을 굵게 할 이름 목록으로 모은다. 빈 값은 건너뛴다. */
export function requirementTerms(items: readonly NamedItem[]): string[] {
  return items.flatMap((item) =>
    [item.name, item.skillName, item.competencyName].filter(
      (value): value is string => typeof value === 'string' && value.trim() !== '',
    ),
  )
}

/** 원문 안의 굵게 할 구간 [start, end) */
export interface TextRange {
  start: number
  end: number
}

/** 인용을 찾을 때 무시하는 글자: 공백·줄바꿈과 폭 없는 공백 */
const IGNORED = /[\s\u200b]/

/** 공백·줄바꿈 차이를 무시하고 quote 가 text 에 처음 나오는 구간을 찾는다. 없으면 null. */
export function findQuoteRange(text: string, quote: string): TextRange | null {
  const needle = [...quote].filter((c) => !IGNORED.test(c)).join('')
  if (needle.length < MIN_TERM_LENGTH) return null
  let packed = ''
  const origin: number[] = [] // packed 의 글자가 원문 몇 번째였는지
  for (let i = 0; i < text.length; i += 1) {
    if (IGNORED.test(text[i])) continue
    packed += text[i]
    origin.push(i)
  }
  const at = packed.indexOf(needle)
  return at < 0 ? null : { start: origin[at], end: origin[at + needle.length - 1] + 1 }
}

function mergeRanges(ranges: TextRange[]): TextRange[] {
  const merged: TextRange[] = []
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    const last = merged[merged.length - 1]
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end)
    else merged.push({ ...range })
  }
  return merged
}

/**
 * 상세 요강에서 굵게 할 구간. terms 의 이름이 나오는 곳은 모두 굵게 하고, 이름(기술명·역량명)이 원문에 하나도 없는
 * 요구 역량은 원문 인용(quote)이 나오는 자리를 굵게 한다(표준 역량명은 원문에 그대로 안 나오는 일이 많다). 인용도 못 찾으면 그대로 둔다.
 */
export function highlightRanges(
  text: string,
  requirements: readonly (NamedItem & { quote?: string | null })[],
  terms: string[],
): TextRange[] {
  const ranges: TextRange[] = []
  let cursor = 0
  for (const piece of splitByTerms(text, terms)) {
    if (piece.strong) ranges.push({ start: cursor, end: cursor + piece.text.length })
    cursor += piece.text.length
  }
  for (const item of requirements) {
    if (splitByTerms(text, requirementTerms([item])).some((piece) => piece.strong)) continue
    const found = findQuoteRange(text, item.quote ?? '')
    if (found) ranges.push(found)
  }
  return mergeRanges(ranges)
}

/** 원문의 offset 위치에서 시작하는 부분 글 text 를, 원문 기준 구간 ranges(겹치지 않고 정렬됨)로 조각낸다. */
export function splitByRanges(text: string, ranges: TextRange[], offset = 0): TextPiece[] {
  const pieces: TextPiece[] = []
  let cursor = 0
  for (const range of ranges) {
    const start = Math.max(range.start - offset, cursor)
    const end = Math.min(range.end - offset, text.length)
    if (end <= start) continue
    push(pieces, text.slice(cursor, start), false)
    push(pieces, text.slice(start, end), true)
    cursor = end
  }
  push(pieces, text.slice(cursor), false)
  return pieces
}
