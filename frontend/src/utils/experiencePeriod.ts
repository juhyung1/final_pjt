// 경험 기간. doneDate 는 시작일이고(분석·체크아웃·챌린지가 이 날짜를 쓴다), endDate 는 선택이다.
// endDate 가 없으면 하루짜리이거나, ongoing 이 true 이면 진행 중이다.

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** 'YYYY-MM-DD' → 'YYYY.MM.DD'. 형식이 맞지 않으면 그대로 돌려준다. */
export function dotDate(date: string): string {
  return DATE.test(date) ? date.replaceAll('-', '.') : date
}

interface PeriodLike {
  doneDate: string
  endDate?: string | null
  ongoing?: boolean
}

/** 목록·상세에 보여 줄 기간 글. 하루짜리는 날짜 하나, 기간은 'A ~ B', 진행 중은 'A ~ 진행 중'. */
export function formatPeriod({ doneDate, endDate, ongoing }: PeriodLike): string {
  const start = dotDate(doneDate)
  if (ongoing) return `${start} ~ 진행 중`
  if (endDate && endDate !== doneDate) return `${start} ~ ${dotDate(endDate)}`
  return start
}

/** 경험 날짜로 고를 수 있는 가장 이른 날. 늦은 쪽 끝은 오늘이다(서버 ExperienceService.MIN_DATE 와 같다). */
export const EXPERIENCE_MIN_DATE = '2000-01-01'

/** 시작일·종료일이 고를 수 있는 범위(2000-01-01 ~ 오늘) 밖이면 오류 문구. 형식이 틀리거나 비었으면 다른 검사가 맡는다. */
export function dateRangeError(date: string | null | undefined, today: string, label: string): string {
  if (!date || !DATE.test(date)) return ''
  if (date < EXPERIENCE_MIN_DATE) return `${label}은 2000년 1월 1일부터 고를 수 있어요.`
  if (date > today) return `${label}은 오늘 이후로 고를 수 없어요.`
  return ''
}

/** 폼 검사: 종료일이 시작일보다 빠르거나, 진행 중인데 종료일이 있거나, 오늘 이후면 오류 문구를 돌려준다. 없으면 ''. */
export function periodError(
  { doneDate, endDate, ongoing }: PeriodLike,
  today: string | null = null,
): string {
  if (!endDate) return ''
  if (!DATE.test(endDate)) return '종료일 형식을 확인해 주세요.'
  if (ongoing) return '진행 중이면 종료일을 비워 주세요.'
  if (DATE.test(doneDate) && endDate < doneDate) return '종료일은 시작일보다 빠를 수 없어요.'
  return today ? dateRangeError(endDate, today, '종료일') : ''
}

/** 목록 필터(기간 시작·끝)의 범위 검사. 달력 밖에서 친 값·주소 쿼리 값도 같은 2000-01-01 ~ 오늘 범위로 본다. 오류가 없으면 ''. */
export function filterRangeError(from: string, to: string, today: string): string {
  const range = dateRangeError(from, today, '기간 시작') || dateRangeError(to, today, '기간 끝')
  if (range) return range
  return from && to && from > to ? '시작일이 끝나는 날짜보다 늦어요.' : ''
}
