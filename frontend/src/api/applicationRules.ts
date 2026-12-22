// JL19 지원 상태 규칙 (S-20 "내 공고 관리" 사이드, S-21 "지원 현황" 탭). 순수 함수와 상수만 둔다. Vue 도, 네트워크 코드도 없다.
// 값 목록·길이·지원일 규칙은 백엔드 ApplicationService·ApplicationDtos 와 같다. 서버가 마지막 판단을 하므로 여기 검사는 미리 알려 주려는 것이다.
// 지원 상태는 이 화면들에만 보여 주고 분석 점수·AI 브리핑에는 쓰지 않는다. 타입은 types/application.ts 에 있다.
// node 테스트(tests/application-*.test.mjs)가 이 파일을 직접 읽으므로 값 import 는 두지 않는다(타입 import 만).
import type { FieldError } from '@/types/api'
import type {
  Application,
  ApplicationError,
  ApplicationForm,
  ApplicationPayload,
  ApplicationStatus,
  ApplicationStatusOption,
  RawApplication,
} from '@/types/application'

/** 지원 상태 값과 화면 글자. 값은 서버가 받는 다섯 가지(대문자 그대로)이고 순서는 지원 흐름 순이다. */
export const APPLICATION_STATUSES: ApplicationStatusOption[] = [
  { value: 'PLANNED', label: '지원 예정' },
  { value: 'APPLIED', label: '지원함' },
  { value: 'INTERVIEW', label: '면접' },
  { value: 'OFFER', label: '합격' },
  { value: 'REJECTED', label: '불합격' },
]

/** S-21 탭의 상태 거르기 선택지. 빈 값은 전체(서버에 status 를 보내지 않는다). */
export const APPLICATION_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: '', label: '전체' },
  ...APPLICATION_STATUSES,
]

export const APPLICATION_MEMO_MAX = 500
/** 서버 목록의 한 쪽 크기(기본 20, 1~50). */
export const APPLICATION_PAGE_SIZE = 20
/** 서버가 받는 지원일 범위. 틀린 연도가 서버 오류가 되지 않게 막는 값이다. */
export const APPLIED_MIN = '2000-01-01'
export const APPLIED_MAX = '2100-12-31'

export const APPLICATION_NOTE =
  '지원 상태와 메모는 나만 보고, 점수와 AI 브리핑에는 반영되지 않아요.'

/** 서버 오류 코드 → 화면 문구. 표에 없는 코드(INVALID_APPLIED_AT 등)는 서버 message 를 그대로 쓴다. */
export const APPLICATION_ERROR_MESSAGES: Record<string, string> = {
  INVALID_STATUS: '지원 상태를 골라 주세요.',
  VALIDATION_FAILED: `메모는 ${APPLICATION_MEMO_MAX}자까지 적을 수 있어요.`,
  POSTING_NOT_FOUND: '공고를 찾을 수 없어요.',
  APPLICATION_NOT_FOUND: '이 공고에 남긴 지원 상태가 없어요.',
  INVALID_PAGE: '페이지를 확인해 주세요.',
  UNAUTHORIZED: '로그인이 필요해요.',
}

/** toApiError 결과를 화면 문구로. */
export function applicationErrorMessage(apiError: ApplicationError | null | undefined): string {
  const code = apiError?.code
  return (
    (code ? APPLICATION_ERROR_MESSAGES[code] : undefined) ??
    apiError?.message ??
    '요청을 처리하지 못했어요.'
  )
}

const labelOf = new Map<string, string>(APPLICATION_STATUSES.map((s) => [s.value, s.label]))

export const isApplicationStatus = (value: unknown): value is ApplicationStatus =>
  typeof value === 'string' && labelOf.has(value)
/** 상태 값의 화면 글자. 모르는 값은 빈 문자열. */
export const applicationStatusLabel = (value: string | null | undefined): string =>
  labelOf.get(value ?? '') ?? ''

/** 아직 지원하지 않은(PLANNED) 상태와 상태를 고르지 않은 때는 지원일을 둘 수 없다. */
export const allowsAppliedAt = (status: string): boolean =>
  isApplicationStatus(status) && status !== 'PLANNED'

/** yyyy-MM-dd 모양이면서 달력에 있는 날짜인지 (2026-02-30 같은 날짜는 아니다). */
export function isRealDate(text: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  if (!match) return false
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

/** 마감일(yyyy-MM-dd)이 오늘(yyyy-MM-dd)보다 이전이면 true. 마감일이 없으면 false. 서버 expired 가 없을 때만 쓴다. */
export const expiredOn = (
  expiresAt: string | null | undefined,
  today: string | null | undefined,
): boolean =>
  typeof expiresAt === 'string' && typeof today === 'string' && expiresAt.slice(0, 10) < today

/**
 * 입력을 검사한다. 오류가 없으면 빈 배열. 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }].
 * 메모는 앞뒤 공백을 지운 뒤 센다(보낼 때도 지운다).
 */
export function validateApplication(
  form: Partial<ApplicationForm> | null | undefined,
): FieldError[] {
  const errors: FieldError[] = []
  const status = form?.status ?? ''
  if (!isApplicationStatus(status)) {
    errors.push({ field: 'status', reason: '지원 상태를 골라 주세요.' })
  }
  if (String(form?.memo ?? '').trim().length > APPLICATION_MEMO_MAX) {
    errors.push({
      field: 'memo',
      reason: `메모는 ${APPLICATION_MEMO_MAX}자까지 적을 수 있어요.`,
    })
  }
  const appliedAt = String(form?.appliedAt ?? '').trim()
  if (appliedAt) {
    if (!isRealDate(appliedAt)) {
      errors.push({ field: 'appliedAt', reason: '지원일은 날짜로 골라 주세요.' })
    } else if (appliedAt < APPLIED_MIN || appliedAt > APPLIED_MAX) {
      errors.push({
        field: 'appliedAt',
        reason: `지원일은 ${APPLIED_MIN}부터 ${APPLIED_MAX} 사이로 골라 주세요.`,
      })
    } else if (status === 'PLANNED') {
      errors.push({ field: 'appliedAt', reason: '지원 예정 상태에는 지원일을 적을 수 없어요.' })
    }
  }
  return errors
}

/** [{ field, reason }] → { field: reason } (BaseInput 의 error 에 넘기기 쉽게). 같은 칸이 여러 번이면 첫 문구. */
export function fieldErrorsToMap(fieldErrors: FieldError[] = []): Record<string, string> {
  const map: Record<string, string> = {}
  for (const e of fieldErrors) if (!(e.field in map)) map[e.field] = e.reason
  return map
}

/** 화면 입력을 PUT 요청 본문으로. 메모는 앞뒤 공백을 지우고 비면 null, 지원일은 지원 예정이면 null 이다(서버는 통째로 바꾼다). */
export function buildApplicationPayload(form: ApplicationForm): ApplicationPayload {
  const status = form.status
  const appliedAt = String(form.appliedAt ?? '').trim()
  return {
    status,
    memo: String(form.memo ?? '').trim() || null,
    appliedAt: allowsAppliedAt(status) && appliedAt ? appliedAt : null,
  }
}

/** 서버 응답 한 건을 화면 모양으로 맞춘다. 메모·지원일이 없으면 빈 문자열(입력칸에 그대로 넣는다), 마감 여부는 서버 값을 믿는다. */
export function normalizeApplication(item: RawApplication): Application {
  return {
    id: item.id,
    postingId: item.postingId ?? null,
    ...(item.livePostingId ? { livePostingId: item.livePostingId } : {}),
    title: item.title ?? '',
    company: item.company ?? '',
    expiresAt: item.expiresAt ?? null,
    expired: typeof item.expired === 'boolean' ? item.expired : null,
    status: item.status ?? '',
    memo: item.memo ?? '',
    appliedAt: item.appliedAt ? String(item.appliedAt).slice(0, 10) : '',
    updatedAt: item.updatedAt ?? null,
  }
}

/** 저장된 지원 상태(없으면 null)에서 입력칸 값을 만든다. */
export function formFromApplication(application: Application | null | undefined): ApplicationForm {
  return {
    status: application?.status ?? '',
    memo: application?.memo ?? '',
    appliedAt: application?.appliedAt ?? '',
  }
}

/** 입력칸이 저장된 값과 같은지(저장하지 않은 수정이 없는지). 저장된 것이 없으면 아무것도 입력하지 않았을 때만 같다. */
export function isSameAsSaved(
  form: ApplicationForm,
  application: Application | null | undefined,
): boolean {
  const saved = formFromApplication(application)
  const payload = buildApplicationPayload(form)
  return (
    payload.status === saved.status &&
    (payload.memo ?? '') === saved.memo.trim() &&
    (payload.appliedAt ?? '') === saved.appliedAt
  )
}

/** 서버 updatedAt(yyyy-MM-ddTHH:mm:ss, 서울 시각)을 "yyyy-MM-dd HH:mm" 으로. 값이 이상하면 빈 문자열. */
export function updatedAtText(value: unknown): string {
  const match = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(String(value ?? ''))
  return match ? `${match[1]} ${match[2]}` : ''
}
