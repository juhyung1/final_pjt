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
