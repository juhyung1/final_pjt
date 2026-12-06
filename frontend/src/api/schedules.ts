// JL20 내 일정 API (S-34 `/schedules`). 모두 회원 전용이다.
// 경로·응답은 API 명세 v1.3 2.18절과 백엔드 ScheduleController 를 따른다. 규칙(값 목록·검사·문구)은 scheduleRules.ts,
// 겹친 요청 규칙은 scheduleFlows.ts 에 있다. 일정은 이 화면에만 보여 주고 분석 점수·AI 에는 쓰지 않는다.
import http from './http'
import { POSTING_CHOICE_SIZE, mergePostingChoices, normalizeSchedule } from './scheduleRules'
import { normalizeApplication } from './applicationRules'
import { normalizeScrap } from './scraps'
import type { PageResponse } from '@/types/api'
import type { RawApplication } from '@/types/application'
import type { RawScrap } from '@/types/posting'
import type {
  PostingChoice,
  RawSchedule,
  RawScheduleList,
  Schedule,
  SchedulePayload,
  ScheduleRange,
} from '@/types/schedule'

export * from './scheduleRules'
export * from './scheduleFlows'

/**
 * GET /schedules?from=&to= — 날짜 범위(둘 다 필수, 포함, 366일 이하, 2000~2100년)의 내 일정.
 * 날짜, 시각(미정이 먼저), id 순서. 400 INVALID_DATE_RANGE. 응답은 { items }.
 */
export async function getSchedules({ from, to }: ScheduleRange): Promise<{ items: Schedule[] }> {
  const { data } = await http.get<RawScheduleList>('/schedules', { params: { from, to } })
  return { items: (data.items ?? []).map(normalizeSchedule) }
}

/**
 * POST /schedules — 본문 { type, title, scheduleDate, scheduleTime?, memo?, postingId? }. 201.
 * 400 INVALID_SCHEDULE_TYPE·INVALID_SCHEDULE_DATE·INVALID_SCHEDULE_TIME·VALIDATION_FAILED, 404 POSTING_NOT_FOUND, 409 SCHEDULE_LIMIT.
 */
export async function createSchedule(payload: SchedulePayload): Promise<Schedule> {
  const { data } = await http.post<RawSchedule>('/schedules', payload)
  return normalizeSchedule(data)
}

/** PATCH /schedules/{id} — 만들기와 같은 칸을 모두 보낸다(안 보낸 시각·메모·공고는 비워진다). 404 SCHEDULE_NOT_FOUND(남의 일정 포함). */
export async function updateSchedule(id: number, payload: SchedulePayload): Promise<Schedule> {
  const { data } = await http.patch<RawSchedule>(`/schedules/${id}`, payload)
  return normalizeSchedule(data)
}

/** DELETE /schedules/{id} — 204. 이미 지웠거나 남의 일정이면 404 SCHEDULE_NOT_FOUND. */
export async function deleteSchedule(id: number): Promise<void> {
  await http.delete(`/schedules/${id}`)
}

/**
 * 공고 연결 선택지: 내 지원 현황(GET /applications)과 관심 공고(GET /scraps)에서 각각 최근 50건을 받아 합친다.
 * 한쪽이 실패해도 다른 쪽으로 선택지를 만들고, 둘 다 실패하면 던진다(화면은 공고 연결 없이도 저장할 수 있다).
 */
export async function listPostingChoices(): Promise<PostingChoice[]> {
  const params = { page: 0, size: POSTING_CHOICE_SIZE }
  const [applications, scraps] = await Promise.allSettled([
    http.get<PageResponse<RawApplication>>('/applications', { params }),
    http.get<PageResponse<RawScrap>>('/scraps', { params }),
  ])
  if (applications.status === 'rejected' && scraps.status === 'rejected') throw applications.reason
  const rows = <T>(result: PromiseSettledResult<{ data: PageResponse<T> }>): T[] =>
    result.status === 'fulfilled' ? (result.value.data.content ?? []) : []
  return mergePostingChoices(
    rows(applications).map(normalizeApplication),
    rows(scraps).map(normalizeScrap),
  )
}
