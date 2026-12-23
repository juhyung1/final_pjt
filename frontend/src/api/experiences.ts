// 경험 기록 API (F1301~F1304) + 역량 선택지. 경로와 필드는 API 명세 초안 v1.3 2.2·2.4절을 따른다.
// 응답 필드 이름이 명세에 정해지지 않은 곳(역량 이름, 체크아웃 필드)은 normalize* 에서 한 번에 맞춘다.
import http from './http'
import { EXPERIENCE_TASK_MAX, EXPERIENCE_TITLE_MAX } from '@/utils/experienceTitle'
import { dateRangeError, periodError } from '@/utils/experiencePeriod'
import { seoulToday } from '@/api/challengeStreak'
import type { FieldError, PageResponse } from '@/types/api'
import type { Option } from '@/types/common'
import type {
  CheckinReason,
  CompetencyLevel,
  CompetencyOption,
  CompetencyTag,
  DeletionImpact,
  Experience,
  ExperienceListParams,
  ExperiencePayload,
  ExperienceType,
  RawCompetencyTag,
  RawExperience,
} from '@/types/experience'

// 종류: ERD 초안 v1.3 experience.type 의 값 목록.
export const EXPERIENCE_TYPES: Option<ExperienceType>[] = [
  { value: 'CLASS', label: '수업' },
  { value: 'ASSIGNMENT', label: '과제' },
  { value: 'PROJECT', label: '프로젝트' },
  { value: 'SELF', label: '자율 학습' },
  { value: 'INTERN', label: '인턴' },
  { value: 'ACTIVITY', label: '대외활동' },
  { value: 'CONTEST', label: '공모전' },
  { value: 'CERT', label: '자격증·교육' },
  { value: 'PARTTIME', label: '아르바이트' },
  { value: 'OTHER', label: '기타' },
]

// 역량 태그 참여 수준: 1 도움을 받아 했어요 · 2 혼자 했어요
export const COMPETENCY_LEVELS: Option<CompetencyLevel>[] = [
  { value: 1, label: '도움을 받아 했어요' },
  { value: 2, label: '혼자 했어요' },
]

// 작성 폼 선택지·상세 칩은 숫자를 앞에 붙인다("1 · 도움을 받아 했어요"). 목록 칩·근거 카드는 숫자 없이 "혼자 했어요"만 쓴다.
export const COMPETENCY_LEVEL_CHOICES: Option<CompetencyLevel>[] = COMPETENCY_LEVELS.map((l) => ({
  value: l.value,
  label: `${l.value} · ${l.label}`,
}))

// 작성 화면에서 고른 역량마다 두는 작은 버튼 두 개
export const COMPETENCY_LEVEL_SHORT: Option<CompetencyLevel>[] = [
  { value: 1, label: '도움받아' },
  { value: 2, label: '혼자' },
]

// 체크아웃 계기: ERD 초안 v1.3 checkin.reason 의 값 목록. (S-08 에서 체크아웃을 읽어 보여 줄 때 쓴다)
export const CHECKIN_REASONS: Option<CheckinReason>[] = [
  { value: 'VOLUNTEER', label: '스스로 했어요' },
  { value: 'ASSIGNED', label: '맡게 됐어요' },
  { value: 'REQUIRED', label: '필수였어요' },
  { value: 'OTHER', label: '기타' },
]

function labelOf<T extends string | number>(
  list: Option<T>[],
  value: T | null | undefined,
): string {
  return list.find((item) => item.value === value)?.label ?? String(value ?? '')
}

export const typeLabel = (value: ExperienceType) => labelOf(EXPERIENCE_TYPES, value)
export const levelLabel = (value: CompetencyLevel | null) => labelOf(COMPETENCY_LEVELS, value)
export const levelChoiceLabel = (value: CompetencyLevel | null) =>
  labelOf(COMPETENCY_LEVEL_CHOICES, value)
export const reasonLabel = (value: CheckinReason) => labelOf(CHECKIN_REASONS, value)

/**
 * 작성·수정 요청 값을 서버 규칙대로 검사한다. 오류가 없으면 빈 배열.
 * 반환 모양은 서버의 fieldErrors 와 같다: [{ field, reason }]
 * 규칙: 시작일(날짜)·종류·한 일(5,000자까지) 필수, 시작일·종료일은 2000-01-01 ~ 오늘, 종료일은 선택(시작일 이후, 진행 중이면 비움), 제목은 100자까지이고 새 기록일 때만(isTitleRequired) 필수, 결과물 링크는 있으면 http(s) 주소, 역량 태그 1개 이상(중복 없음, 수준 1 또는 2).
 */
export function validateExperience(
  payload: ExperiencePayload,
  isTitleRequired = false,
  // 서버(ExperienceService)와 같은 서울 날짜. 브라우저 시간대 날짜를 쓰면 해외에서 경계 날짜가 어긋난다(PR #687 Codex P2).
  today: string = seoulToday(),
): FieldError[] {
  const errors: FieldError[] = []
  if (!payload.doneDate || !/^\d{4}-\d{2}-\d{2}$/.test(payload.doneDate)) {
    errors.push({ field: 'doneDate', reason: '시작일을 입력해 주세요.' })
  } else {
    const startReason = dateRangeError(payload.doneDate, today, '시작일')
    if (startReason) errors.push({ field: 'doneDate', reason: startReason })
  }
  const endReason = periodError(
    { doneDate: payload.doneDate, endDate: payload.endDate, ongoing: payload.ongoing },
    today,
  )
  if (endReason) errors.push({ field: 'endDate', reason: endReason })
  if (!EXPERIENCE_TYPES.some((t) => t.value === payload.type)) {
    errors.push({ field: 'type', reason: '종류를 골라 주세요.' })
  }
  const title = payload.title?.trim() ?? ''
  if (isTitleRequired && !title) {
    errors.push({ field: 'title', reason: '제목을 적어 주세요.' })
  } else if (title.length > EXPERIENCE_TITLE_MAX) {
    errors.push({ field: 'title', reason: `제목은 ${EXPERIENCE_TITLE_MAX}자까지 적을 수 있어요.` })
  }
  if (!payload.task || !payload.task.trim()) {
    errors.push({ field: 'task', reason: '한 일을 적어 주세요.' })
  } else if (payload.task.length > EXPERIENCE_TASK_MAX) {
    errors.push({
      field: 'task',
      reason: `한 일은 ${EXPERIENCE_TASK_MAX.toLocaleString('ko-KR')}자까지 적을 수 있어요.`,
    })
  }
  if (payload.outputLink && !/^https?:\/\/\S+$/i.test(payload.outputLink)) {
    errors.push({
      field: 'outputLink',
      reason: 'http:// 또는 https://로 시작하는 링크를 적어 주세요.',
    })
  }
  const tags = payload.competencies ?? []
  // 태그는 선택이다(없이 저장한 뒤 AI 역량 추천으로 붙일 수 있다). 고른 태그는 중복 없이 수준이 있어야 한다.
  if (new Set(tags.map((t) => t.competencyId)).size !== tags.length) {
    errors.push({ field: 'competencies', reason: '이미 고른 역량이에요.' })
  } else if (tags.some((t) => !COMPETENCY_LEVELS.some((l) => l.value === t.level))) {
    errors.push({ field: 'competencies', reason: '역량마다 참여 수준을 골라 주세요.' })
  }
  return errors
}

function cleanParams(params: object = {}): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

// 역량 이름 필드가 명세에 없다. ERD 의 competency.display_name 을 기준으로 name 도 받아 준다.
function normalizeTag(tag: RawCompetencyTag): CompetencyTag {
  return {
    competencyId: (tag.competencyId ?? tag.id) as number,
    name: tag.displayName ?? tag.name ?? '',
    level: tag.level ?? null,
  }
}

function normalizeExperience(item: RawExperience): Experience {
  return {
    ...item,
    endDate: item.endDate ?? null,
    ongoing: item.ongoing ?? false,
    competencies: (item.competencies ?? []).map(normalizeTag),
    checkins: item.checkins ?? [],
  }
}

/** F1302 GET /experiences — 내 기록 페이지. { content, page, size, totalElements } */
export async function listExperiences(
  params: ExperienceListParams,
): Promise<PageResponse<Experience>> {
  const { data } = await http.get<PageResponse<RawExperience>>('/experiences', {
    params: cleanParams(params),
  })
  return { ...data, content: (data.content ?? []).map(normalizeExperience) }
}

/** F1302 GET /experiences/{id} — 기록 + 태그 + 체크아웃 */
export async function getExperience(id: number | string): Promise<Experience> {
  const { data } = await http.get<RawExperience>(`/experiences/${id}`)
  return normalizeExperience(data)
}

/** F1301 POST /experiences → { id } */
export async function createExperience(payload: ExperiencePayload): Promise<{ id: number }> {
  const { data } = await http.post<{ id: number }>('/experiences', payload)
  return data
}

/** F1303 PATCH /experiences/{id} */
export async function updateExperience(
  id: number | string,
  payload: ExperiencePayload,
): Promise<Experience> {
  const { data } = await http.patch<Experience>(`/experiences/${id}`, payload)
  return data
}

/** F1304 DELETE /experiences/{id} (204) */
export async function deleteExperience(id: number | string): Promise<void> {
  await http.delete(`/experiences/${id}`)
}

/**
 * GET /experiences/{id}/deletion-impact — 지우면 함께 사라질 챌린지 인증 수(WT-07).
 * 덤 안내라 실패해도 전역 오류 토스트를 띄우지 않는다(확인창은 기존 문장만 보인다).
 */
export async function getExperienceDeletionImpact(id: number | string): Promise<DeletionImpact> {
  const { data } = await http.get<DeletionImpact>(`/experiences/${id}/deletion-impact`, {
    skipErrorToast: true,
  })
  return data
}

/** 역량 사전 한 건. 서버 CompetencyResponse 중 화면이 쓰는 필드만 적었다(이름은 displayName, 예전 응답은 name). */
interface RawCompetency {
  id: number
  displayName?: string
  name?: string
}

/** GET /competencies?jobRoleId=&keyword= — 경험 태그·필터용 역량 목록. 배열 또는 페이지 응답을 모두 받는다. */
export async function listCompetencies(params?: {
  jobRoleId?: number | string
  keyword?: string
}): Promise<CompetencyOption[]> {
  const { data } = await http.get<RawCompetency[] | PageResponse<RawCompetency>>('/competencies', {
    params: cleanParams(params),
  })
  const rows = Array.isArray(data) ? data : (data.content ?? [])
  return rows.map((c) => ({ id: c.id, name: c.displayName ?? c.name ?? '' }))
}
