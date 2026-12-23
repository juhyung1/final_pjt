// S-35 자소서 초안(C1, COVER_DRAFT)·첨삭(C2, COVER_REVIEW)·다시 쓰기(C3, COVER_REWRITE)의 순수 규칙. http 를 불러오지 않아 노드 테스트로 확인한다.
// 길이 한도는 서버(CoverRequests)와 같다. 서버도 다시 검사하므로 여기서는 입력 중에 안내하는 용도다. 타입은 types/cover.ts 에 있다.
import { aiErrorMessage } from '../utils/aiErrorMessage.ts'
import type { HelperRef, RawHelperRef } from '@/types/posting'
import type {
  CoverCheck,
  CoverCheckStatus,
  CoverDraft,
  CoverError,
  CoverFeatures,
  CoverMaterial,
  CoverQuestionInput,
  CoverRequestQuestion,
  CoverReview,
  CoverRewriteAnswer,
  RawCoverDraft,
  RawCoverReview,
  RawCoverReviewAnswer,
  RawCoverRewrite,
} from '@/types/cover'

export const MAX_QUESTIONS = 3
export const MAX_QUESTION_CHARS = 200
export const MIN_LIMIT = 100
export const MAX_LIMIT = 2000
export const DEFAULT_LIMIT = 500
export const MAX_TEXT_CHARS = 3000
export const MAX_ANSWER_CHARS = 500

export const FEATURES: CoverFeatures = {
  draft: 'COVER_DRAFT',
  review: 'COVER_REVIEW',
  rewrite: 'COVER_REWRITE',
}

/** 글자 수: 공백을 포함해 센다 (서버와 같은 유니코드 코드 포인트 기준). */
export function charCount(text: unknown): number {
  return Array.from(String(text ?? '')).length
}

export function emptyQuestion(): CoverQuestionInput {
  return { question: '', limit: DEFAULT_LIMIT, text: '' }
}

/**
 * 입력한 문항을 서버 요청 모양으로 바꾼다. 앞뒤 공백을 떼고, 초안(review=false)은 text 를 보내지 않는다.
 * 비어 있는 문항(문항·글이 모두 빈 칸)은 뺀다.
 */
export function toRequestQuestions(
  questions: CoverQuestionInput[],
  review: boolean,
): CoverRequestQuestion[] {
  return questions
    .map((q) => ({
      question: String(q.question ?? '').trim(),
      limit: Number(q.limit),
      text: String(q.text ?? '').trim(),
    }))
    .filter((q) => q.question !== '' || (review && q.text !== ''))
    .map((q) => (review ? q : { question: q.question, limit: q.limit }))
}

/**
 * 초안은 경험 근거가 있어야 해서, "사용할 경험"을 모두 빼면 요청 전에 막는다(서버도 409 COVER_EXPERIENCE_EMPTY).
 * 고를 경험이 처음부터 없으면(choiceCount 0) 여기서 막지 않고 서버 안내("경험을 먼저 기록해 주세요")를 따른다.
 * 첨삭은 경험 없이도 되므로 막지 않는다.
 */
export function validateExperienceChoice(
  choiceCount: number,
  keptCount: number,
  review: boolean,
): string {
  if (review || choiceCount === 0 || keptCount > 0) return ''
  return '사용할 경험을 하나 이상 남겨 주세요.'
}

/**
 * 초안 아래 "근거를 찾지 못한 문단" 안내 문구. 이 신호는 초안을 만들 때 서버가 문단마다 단 값이라
 * 첨삭 결과와 따로 온다. 첨삭을 받았는데 짚은 문장이 없으면 서로 다른 신호라는 점을 문구로 밝힌다(경고를 숨기지는 않는다).
 */
export function ungroundedNote(reviewDone: boolean, claimCount: number): string {
  if (reviewDone && claimCount === 0) {
    return '초안을 만들 때 내 경험 기록에서 근거를 찾지 못한 문단이 있었어요. 첨삭에서는 근거 부족으로 짚은 문장이 없었지만, 경험처럼 적은 문장이 사실과 맞는지 한 번 더 확인해 주세요.'
  }
  const lead =
    '내 경험 기록에서 근거를 찾지 못한 문단이 있어요. 경험처럼 적은 문장이 사실과 맞는지 확인해 주세요.'
  return reviewDone ? lead : `${lead} "첨삭 받기"로 문장마다 확인할 수 있어요.`
}

/** 요청 전에 입력을 검사한다. 문제가 없으면 빈 문자열, 있으면 화면에 보일 문구 하나. */
export function validateQuestions(questions: CoverQuestionInput[], review: boolean): string {
  const list = toRequestQuestions(questions, review)
  if (list.length === 0) return '문항을 입력해 주세요.'
  if (list.length > MAX_QUESTIONS) return `문항은 최대 ${MAX_QUESTIONS}개예요.`
  for (const [i, q] of list.entries()) {
    const n = i + 1
    if (q.question === '') return `${n}번 문항을 입력해 주세요.`
    if (charCount(q.question) > MAX_QUESTION_CHARS) {
      return `${n}번 문항은 ${MAX_QUESTION_CHARS}자 이내로 입력해 주세요.`
    }
    if (!Number.isInteger(q.limit) || q.limit < MIN_LIMIT || q.limit > MAX_LIMIT) {
      return `${n}번 문항의 글자 수 제한은 ${MIN_LIMIT}~${MAX_LIMIT}자로 입력해 주세요.`
    }
    if (review) {
      const text = q.text ?? ''
      if (text === '') return `${n}번 문항에 첨삭받을 글을 입력해 주세요.`
      if (charCount(text) > MAX_TEXT_CHARS) {
        return `${n}번 문항의 글은 ${MAX_TEXT_CHARS}자 이내로 입력해 주세요.`
      }
    }
  }
  return ''
}

// 같은 입력이면 같은 키: 문자열을 53비트 수로 접는다(cyrb53). 서버가 요청 내용을 다시 비교하므로 충돌해도 409 로 막힌다.
function hash53(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/**
 * Idempotency-Key. 같은 공고·같은 기능·같은 문항 입력이면 같은 키라서 서버가 이전 결과를 다시 보여 주고 한도를 다시 쓰지 않는다.
 * "다시 만들기"는 fresh 를 넘겨 새 키로 요청한다(한도 1회).
 */
export function requestKey(
  feature: string,
  postingId: number | string,
  questions: CoverRequestQuestion[],
  fresh = '',
): string {
  const base = `${feature}|${postingId}|${JSON.stringify(questions)}`
  const kind = feature.replace('COVER_', '').toLowerCase()
  return `cover-${kind}-${postingId}-${hash53(base)}${fresh ? `-${fresh}` : ''}`
}

const refs = (list: RawHelperRef[] | null | undefined): HelperRef[] => {
  const rows: (RawHelperRef | null)[] = Array.isArray(list) ? list : []
  const result: HelperRef[] = []
  for (const r of rows) {
    if (r && r.id != null) result.push({ id: r.id, name: String(r.name ?? '') })
  }
  return result
}

/**
 * 초안 결과를 화면 모양으로 바꾼다. 문단마다 근거 경험(experiences)·공고 요구(requirements)가 있고,
 * 경험 근거가 없는 문단은 grounded=false 다. 서버가 인용한 경험에 없는 공고 기술을 쓴 문단을 grounded=false·unsupportedSkills 로
 * 표시하므로 서버 값이 false 면 따른다(이전 결과처럼 값이 없으면 경험 유무로 정한다). 글자 수는 서버가 센 값(charCount)을 쓰되 없으면 직접 센다.
 */
export function normalizeCoverDraft(result: RawCoverDraft | null | undefined): CoverDraft {
  const answers = result?.answers
  return {
    answers: (Array.isArray(answers) ? answers : []).map((a, i) => {
      const rawParagraphs = a.paragraphs
      const paragraphs = (Array.isArray(rawParagraphs) ? rawParagraphs : []).flatMap((p) => {
        if (typeof p?.text !== 'string' || !p.text) return []
        const experiences = refs(p.experiences)
        return [
          {
            text: p.text,
            experiences,
            requirements: refs(p.requirements),
            grounded: p.grounded !== false && experiences.length > 0,
            unsupportedSkills: Array.isArray(p.unsupportedSkills)
              ? p.unsupportedSkills.filter((s): s is string => typeof s === 'string' && s !== '')
              : [],
          },
        ]
      })
      const limit = Number(a.limit) || 0
      const count =
        typeof a.charCount === 'number' && Number.isInteger(a.charCount)
          ? a.charCount
          : paragraphs.reduce((sum, p) => sum + charCount(p.text), 0)
      return {
        no: a.no ?? i + 1,
        question: String(a.question ?? ''),
        limit,
        charCount: count,
        overBy: Math.max(0, count - limit),
        paragraphs,
      }
    }),
  }
}

/** 복사용 글: 문단 사이를 한 줄 비운다. */
export function draftAnswerText(answer: { paragraphs: { text: string }[] }): string {
  return answer.paragraphs.map((p) => p.text).join('\n\n')
}

/**
 * 초안을 첨삭 입력으로 옮길 문항 목록. 초안 요청은 빈 문항을 빼고 보내므로 입력 칸의 순서와
 * 답변 순서가 다를 수 있다. 그래서 답변에 함께 온 문항·글자 수·글을 한 묶음으로 쓴다.
 */
export function questionsFromDraft(draft: CoverDraft): CoverQuestionInput[] {
  return draft.answers.map((a) => ({
    question: a.question,
    limit: a.limit,
    text: draftAnswerText(a),
  }))
}

/** 한 공고에서 초안이 쓴 공고 요구(중복 없이, 처음 나온 순서). */
export function usedRequirements(draft: CoverDraft): HelperRef[] {
  const seen = new Map<number, HelperRef>()
  for (const a of draft.answers) {
    for (const p of a.paragraphs) {
      for (const r of p.requirements) if (!seen.has(r.id)) seen.set(r.id, r)
    }
  }
  return [...seen.values()]
}

const STATUSES: readonly string[] = ['GOOD', 'WEAK', 'MISSING'] satisfies CoverCheckStatus[]

function normalizeChecks(list: RawCoverReviewAnswer['checks']): CoverCheck[] {
  return (Array.isArray(list) ? list : []).flatMap((c) =>
    c?.key && c.label && STATUSES.includes(c.status ?? '')
      ? [
          {
            key: c.key,
            label: c.label,
            status: c.status as CoverCheckStatus,
            quote: c.quote ?? '',
            comment: c.comment ?? '',
            question: c.status === 'GOOD' ? '' : (c.question ?? ''),
            hint: c.hint ?? '',
          },
        ]
      : [],
  )
}

function normalizeMaterial(raw: RawCoverReviewAnswer['material']): CoverMaterial | null {
  const [experience] = refs(raw?.experience ? [raw.experience] : [])
  return experience && raw?.reason ? { experience, reason: raw.reason } : null
}

/** 다시 쓰기 결과에서 요청한 문항(하나)의 글. 글이 없으면 null. */
export function normalizeCoverRewrite(
  result: RawCoverRewrite | null | undefined,
  index = 0,
): CoverRewriteAnswer | null {
  const answer = result?.answers?.[index]
  if (!answer?.text) return null
  const limit = Number(answer.limit) || 0
  const count = charCount(answer.text)
  return {
    text: answer.text,
    limit,
    charCount: count,
    overBy: limit > 0 ? Math.max(0, count - limit) : 0,
    unsupportedSkills: (answer.unsupportedSkills ?? []).filter((s): s is string => Boolean(s)),
    isTrimmed: answer.isTrimmed === true,
  }
}

/** 첨삭 결과를 화면 모양으로 바꾼다. 빠진 요구는 서버가 정한 목록이고 sentence 만 AI 문장이다. */
export function normalizeCoverReview(result: RawCoverReview | null | undefined): CoverReview {
  const missing = result?.missing
  const answers = result?.answers
  return {
    missing: (Array.isArray(missing) ? missing : []).map((m) => ({
      requirementId: m.requirementId,
      name: String(m.name ?? ''),
      competencyName: String(m.competencyName ?? ''),
      requirementType: m.requirementType ?? 'UNSPECIFIED',
      hasExperience: m.hasExperience === true,
      sentence: typeof m.sentence === 'string' ? m.sentence : '',
    })),
    answers: (Array.isArray(answers) ? answers : []).map((a, i) => {
      const limit = Number(a.limit) || 0
      const count = Number(a.charCount) || 0
      const claims = a.claims
      const suggestions = a.suggestions
      return {
        no: a.no ?? i + 1,
        question: String(a.question ?? ''),
        text: typeof a.text === 'string' ? a.text : '',
        limit,
        charCount: count,
        overBy: Math.max(0, count - limit),
        questionType: a.questionTypeLabel ?? '',
        checks: normalizeChecks(a.checks),
        material: normalizeMaterial(a.material),
        claims: (Array.isArray(claims) ? claims : []).flatMap((c) =>
          typeof c?.quote === 'string' && c.quote
            ? [{ quote: c.quote, reason: String(c.reason ?? ''), experiences: refs(c.experiences) }]
            : [],
        ),
        suggestions: (Array.isArray(suggestions) ? suggestions : []).flatMap((s, index) => {
          if (typeof s !== 'string' || !s) return []
          const edit = Array.isArray(a.suggestionEdits) ? a.suggestionEdits[index] : null
          return [
            {
              quote: edit?.text === s && typeof edit.quote === 'string' ? edit.quote : '',
              text: s,
            },
          ]
        }),
      }
    }),
  }
}

/** 알림 결과의 원문은 입력칸이 비었고 문항이 같을 때만 복원한다. */
export function recoverReviewText(
  current: string,
  question: string,
  resultQuestion: string,
  saved: string,
): string {
  return current === '' && question.trim() === resultQuestion.trim() && resultQuestion.trim() !== ''
    ? saved
    : current
}

/** 원문이 현재 글에 정확히 한 번만 있을 때만 바꿔 엉뚱한 문장을 덮지 않는다. */
export function applyCoverSuggestion(
  current: string,
  quote: string,
  replacement: string,
): string | null {
  if (!quote || !replacement) return null
  const index = current.indexOf(quote)
  if (index < 0 || current.indexOf(quote, index + 1) >= 0) return null
  return current.slice(0, index) + replacement + current.slice(index + quote.length)
}

/** 서버 오류 코드별 안내 문구. 없으면 서버 메시지를 그대로 쓴다. */
export function coverErrorMessage(error: CoverError | null | undefined): string {
  switch (error?.code) {
    case 'EVAL_POSTING_LOCKED':
      return '평가용 공고는 최종 평가가 끝날 때까지 자소서 도우미를 쓸 수 없어요.'
    case 'POSTING_REQUIREMENTS_EMPTY':
      return '요구 역량을 검수하고 있는 공고라 아직 쓸 수 없어요.'
    case 'COVER_EXPERIENCE_EMPTY':
      return '경험 기록이 있어야 초안을 만들 수 있어요. 경험을 먼저 기록해 주세요.'
    case 'AI_RATE_LIMITED':
      return aiErrorMessage('AI_RATE_LIMITED', undefined, error.message)
    default:
      return error?.message || '요청하지 못했어요. 잠시 후 다시 시도해 주세요.'
  }
}
