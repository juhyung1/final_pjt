// JL20 내 일정 규칙 (S-34). 순수 함수와 상수만 둔다. Vue 도, 네트워크 코드도 없다.
// 값 목록·길이·날짜·시각 규칙은 백엔드 ScheduleService·ScheduleDtos 와 같다. 서버가 마지막 판단을 하므로 여기 검사는 미리 알려 주려는 것이다.
// 일정은 이 화면에만 보여 주고 분석 점수·AI 브리핑에는 쓰지 않는다.
import { isRealDate } from './applicationRules.ts'
import type { FieldError } from '@/types/api'
import type { Option } from '@/types/common'
import type {
  FormForOpenOptions,
  PostingChoice,
  PostingChoiceSource,
  RawSchedule,
  Schedule,
  ScheduleDayGroup,
  ScheduleError,
  ScheduleForm,
  SchedulePayload,
  ScheduleRange,
  ScheduleType,
} from '@/types/schedule'

/** 일정 종류 값과 화면 글자. 값은 서버가 받는 세 가지(대문자 그대로)이다. */
export const SCHEDULE_TYPES: Option<ScheduleType>[] = [
  { value: 'DEADLINE', label: '공고 마감' },
  { value: 'INTERVIEW', label: '면접' },
  { value: 'ETC', label: '기타' },
]

export const SCHEDULE_TITLE_MAX = 100
export const SCHEDULE_MEMO_MAX = 500
/** 한 사람이 가질 수 있는 일정 수(서버 한도, 넘으면 409 SCHEDULE_LIMIT). */
export const SCHEDULE_MAX_PER_USER = 500
/** 서버가 받는 날짜 범위. 틀린 연도가 서버 오류가 되지 않게 막는 값이다. */
export const SCHEDULE_DATE_MIN = '2000-01-01'
export const SCHEDULE_DATE_MAX = '2100-12-31'
/** 공고 연결 선택지를 만들 때 스크랩·지원 현황에서 각각 가져올 최대 건수(서버 쪽 최대 크기). */
export const POSTING_CHOICE_SIZE = 50

export const SCHEDULE_NOTE = '일정은 나만 보고, 점수와 AI 브리핑에는 반영되지 않아요.'

/** 서버 오류 코드 → 화면 문구. 표에 없는 코드는 서버 message 를 그대로 쓴다. */
export const SCHEDULE_ERROR_MESSAGES: Record<string, string> = {
  INVALID_SCHEDULE_TYPE: '일정 종류를 골라 주세요.',
  INVALID_SCHEDULE_DATE: '날짜를 확인해 주세요.',
  INVALID_SCHEDULE_TIME: '시각을 확인해 주세요.',
  INVALID_DATE_RANGE: '볼 기간을 확인해 주세요.',
  VALIDATION_FAILED: '입력한 내용을 확인해 주세요.',
  POSTING_NOT_FOUND: '연결한 공고를 찾을 수 없어요.',
  SCHEDULE_NOT_FOUND: '일정을 찾을 수 없어요. 이미 지워졌을 수 있어요.',
  SCHEDULE_LIMIT: `일정은 ${SCHEDULE_MAX_PER_USER}개까지 만들 수 있어요. 지난 일정을 지운 뒤 다시 만들어 주세요.`,
  UNAUTHORIZED: '로그인이 필요해요.',
}

/** toApiError 결과를 화면 문구로. */
export function scheduleErrorMessage(apiError: ScheduleError | null | undefined): string {
  const code = apiError?.code
  return (
    (code ? SCHEDULE_ERROR_MESSAGES[code] : undefined) ??
    apiError?.message ??
    '요청을 처리하지 못했어요.'
  )
}

const typeLabelOf = new Map<string, string>(SCHEDULE_TYPES.map((t) => [t.value, t.label]))

export const isScheduleType = (value: string): value is ScheduleType => typeLabelOf.has(value)
/** 종류 값의 화면 글자. 모르는 값은 빈 문자열. */
export const scheduleTypeLabel = (value: string): string => typeLabelOf.get(value) ?? ''

/** HH:mm(00:00~23:59)만 받는다. 서버와 같은 규칙이다(초는 받지 않는다). */
export const isScheduleTime = (text: unknown): boolean =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(String(text ?? ''))

/** 일정 날짜가 서버가 받는 범위(2000-01-01~2100-12-31) 안의 실제 날짜인지. */
export const isScheduleDate = (text: string): boolean =>
  isRealDate(text) && text >= SCHEDULE_DATE_MIN && text <= SCHEDULE_DATE_MAX

// ---------- 입력 검사·요청 본문 ----------

/** 일정 입력의 빈 값. 날짜는 새 일정이 놓일 날(기본값)로 채운다. postingId 는 select 값이라 문자열(없으면 빈 문자열). */
export function emptyScheduleForm(date = ''): ScheduleForm {
  return { type: '', title: '', scheduleDate: date, scheduleTime: '', memo: '', postingId: '' }
}

/** 저장된 일정(정규화한 것)에서 입력칸 값을 만든다. */
export function formFromSchedule(schedule: Schedule | null | undefined): ScheduleForm {
  return {
    type: schedule?.type ?? '',
    title: schedule?.title ?? '',
    scheduleDate: schedule?.scheduleDate ?? '',
    scheduleTime: schedule?.scheduleTime ?? '',
    memo: schedule?.memo ?? '',
    postingId: schedule?.postingId ? String(schedule.postingId) : '',
  }
}

/**
 * 입력창이 무엇을 위한 것인지 가르는 열쇠: 새 일정은 'new', 고치기는 일정 번호 글자('5').
 * 저장에 실패했을 때 남겨 둔 입력(초안)이 같은 대상의 입력창에만 돌아가게 하려고 쓴다.
 */
export const scheduleTargetKey = (schedule: { id?: number | null } | null | undefined): string =>
  schedule?.id === undefined || schedule?.id === null ? 'new' : String(schedule.id)

/**
 * 입력창을 열 때 채울 값. 남겨 둔 초안(저장하다 실패한 입력)이 있으면 그 복사본, 없으면 고치기는 저장된 값·새 일정은 빈 칸에 기본 날짜.
 * 초안은 부른 쪽의 객체를 그대로 두지 않고 복사해서 돌려준다(입력창에서 고쳐도 남겨 둔 초안이 바뀌지 않게).
 */
export function formForOpen({
  schedule = null,
  defaultDate = '',
  draft = null,
}: FormForOpenOptions = {}): ScheduleForm {
  if (draft) return { ...draft }
  return schedule ? formFromSchedule(schedule) : emptyScheduleForm(defaultDate)
}

/**
 * 입력을 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }].
 * 제목·메모는 앞뒤 공백을 지운 뒤 센다(보낼 때도 지운다).
 */
export function validateSchedule(form: ScheduleForm | null | undefined): FieldError[] {
  const errors: FieldError[] = []
  if (!isScheduleType(form?.type ?? '')) {
    errors.push({ field: 'type', reason: '일정 종류를 골라 주세요.' })
  }
  const title = String(form?.title ?? '').trim()
  if (title.length === 0) {
    errors.push({ field: 'title', reason: '제목을 입력해 주세요.' })
  } else if (title.length > SCHEDULE_TITLE_MAX) {
    errors.push({ field: 'title', reason: `제목은 ${SCHEDULE_TITLE_MAX}자까지 적을 수 있어요.` })
  }
  const date = String(form?.scheduleDate ?? '').trim()
  if (!date) {
    errors.push({ field: 'scheduleDate', reason: '날짜를 골라 주세요.' })
  } else if (!isScheduleDate(date)) {
    errors.push({
      field: 'scheduleDate',
      reason: `날짜는 ${SCHEDULE_DATE_MIN}부터 ${SCHEDULE_DATE_MAX} 사이로 골라 주세요.`,
    })
  }
  const time = String(form?.scheduleTime ?? '').trim()
  if (time && !isScheduleTime(time)) {
    errors.push({ field: 'scheduleTime', reason: '시각은 시:분(예: 14:30)으로 골라 주세요.' })
  }
  if (String(form?.memo ?? '').trim().length > SCHEDULE_MEMO_MAX) {
    errors.push({ field: 'memo', reason: `메모는 ${SCHEDULE_MEMO_MAX}자까지 적을 수 있어요.` })
  }
  return errors
}

/** 화면 입력을 POST·PATCH 요청 본문으로. 제목·메모는 앞뒤 공백을 지우고 메모가 비면 null, 시각·공고가 없으면 null 이다(서버는 통째로 바꾼다). */
export function buildSchedulePayload(form: ScheduleForm): SchedulePayload {
  const postingId = Number(form.postingId)
  return {
    type: form.type,
    title: String(form.title ?? '').trim(),
    scheduleDate: String(form.scheduleDate ?? '').trim(),
    scheduleTime: String(form.scheduleTime ?? '').trim() || null,
    memo: String(form.memo ?? '').trim() || null,
    postingId: Number.isInteger(postingId) && postingId > 0 ? postingId : null,
  }
}

/** 서버 응답 한 건을 화면 모양으로 맞춘다. 시각·메모가 없으면 빈 문자열, 공고가 없으면 postingId null. */
export function normalizeSchedule(item: RawSchedule): Schedule {
  return {
    id: item.id,
    type: item.type ?? '',
    title: item.title ?? '',
    scheduleDate: item.scheduleDate ? String(item.scheduleDate).slice(0, 10) : '',
    scheduleTime: item.scheduleTime ? String(item.scheduleTime).slice(0, 5) : '',
    memo: item.memo ?? '',
    postingId: item.postingId ?? null,
    postingTitle: item.postingTitle ?? '',
    company: item.company ?? '',
    ...(item.livePostingId ? { livePostingId: item.livePostingId } : {}),
  }
}

// ---------- 월 보기 ----------

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

const pad = (n: number): string => String(n).padStart(2, '0')

export const isMonthText = (text: unknown): boolean =>
  /^\d{4}-(0[1-9]|1[0-2])$/.test(String(text ?? ''))

/** 날짜(yyyy-MM-dd)가 든 달(yyyy-MM). */
export const monthOf = (dateText: string): string => String(dateText).slice(0, 7)

/** 한 달 앞뒤로. 서버가 받는 범위(2000-01~2100-12) 밖이면 null. */
export function shiftMonth(month: string, delta: number): string | null {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + delta
  const next = `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`.padStart(7, '0')
  return next >= monthOf(SCHEDULE_DATE_MIN) && next <= monthOf(SCHEDULE_DATE_MAX) ? next : null
}

/** 그 달의 첫날·마지막 날. 서버 GET /schedules 의 from·to 로 보낸다(31일 이하라 366일 한도 안이다). */
export function monthRange(month: string): ScheduleRange {
  const [y, m] = month.split('-').map(Number)
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${pad(lastDay)}` }
}

/** "2026년 12월" */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${y}년 ${m}월`
}

/** "12월 10일 (목)". 요일은 UTC 날짜로 계산해 기기 시간대와 상관없다. */
export function dateLabel(dateText: string): string {
  const [y, m, d] = String(dateText).split('-').map(Number)
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]
  return `${m}월 ${d}일 (${weekday})`
}

/** 시각 글자. 시각이 없으면 "시각 미정". */
export const timeLabel = (time: string): string => time || '시각 미정'

/** 새 일정의 기본 날짜: 보고 있는 달이 이번 달이면 오늘, 아니면 그 달 1일. */
export function defaultNewDate(month: string, today: string): string {
  return monthOf(today) === month ? today : `${month}-01`
}

/** 서버가 준 순서(날짜, 시각 미정이 먼저, 시각, id)를 바꾸지 않고 같은 날짜끼리 묶는다. 반환: [{ date, label, items }]. */
export function groupByDate(items: Schedule[]): ScheduleDayGroup[] {
  const groups: ScheduleDayGroup[] = []
  for (const item of items) {
    const last = groups[groups.length - 1]
    if (last && last.date === item.scheduleDate) {
      last.items.push(item)
    } else {
      groups.push({ date: item.scheduleDate, label: dateLabel(item.scheduleDate), items: [item] })
    }
  }
  return groups
}

// ---------- 공고 연결 선택지 ----------

/**
 * 공고 연결 선택지: 내 지원 현황 공고, 내 관심 공고 순으로 합치고 같은 공고는 한 번만 둔다.
 * 반환: [{ postingId, title, company }]. 항목은 정규화한 지원 상태·스크랩이다(postingId·title·company 가 있다).
 */
export function mergePostingChoices(
  applications: PostingChoiceSource[] = [],
  scraps: PostingChoiceSource[] = [],
): PostingChoice[] {
  const seen = new Set<number>()
  const choices: PostingChoice[] = []
  for (const item of [...applications, ...scraps]) {
    if (!item?.postingId || seen.has(item.postingId)) continue
    seen.add(item.postingId)
    choices.push({
      postingId: item.postingId,
      title: item.title ?? '',
      company: item.company ?? '',
    })
  }
  return choices
}

/** 선택지의 화면 글자 "회사 · 제목". 회사가 없으면 제목만. */
export const postingChoiceLabel = (choice: PostingChoice): string =>
  choice.company ? `${choice.company} · ${choice.title}` : choice.title

/**
 * 수정 중인 일정이 이미 연결한 공고가 선택지 밖(관심·지원 목록 밖)이면 맨 앞에 더해 연결이 선택지에서 사라지지 않게 한다.
 * current 는 정규화한 일정(없으면 null).
 */
export function postingOptions(
  choices: PostingChoice[],
  current: Schedule | null | undefined,
): PostingChoice[] {
  if (!current?.postingId || choices.some((c) => c.postingId === current.postingId)) return choices
  return [
    { postingId: current.postingId, title: current.postingTitle || '연결한 공고', company: '' },
    ...choices,
  ]
}
