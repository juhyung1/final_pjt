// JL19 지원 상태 API (S-20 "내 공고 관리" 사이드, S-21 "지원 현황" 탭). 모두 회원 전용이다.
// 경로·응답은 API 명세 v1.3 2.17절과 백엔드 ApplicationController 를 따른다. 규칙(값 목록·검사·문구)은 applicationRules.ts,
// 겹친 요청 규칙은 applicationFlows.ts 에 있다. 지원 상태는 이 화면들에만 보여 주고 분석 점수·AI 에는 쓰지 않는다.
import http from './http'
import { APPLICATION_PAGE_SIZE, normalizeApplication } from './applicationRules.ts'
import type { PageResponse } from '@/types/api'
import type {
  Application,
  ApplicationListQuery,
  ApplicationPage,
  ApplicationPayload,
  ApplicationTarget,
  RawApplication,
} from '@/types/application'

export * from './applicationRules.ts'
export * from './applicationFlows.ts'

/** 실시간 공공기관 공고는 job_posting 에 없어서 경로가 다르다(12/22). 응답과 오류 코드는 같다. */
const applicationPath = (target: ApplicationTarget) =>
  typeof target === 'object'
    ? `/postings/live/${target.livePostingId}/application`
    : `/postings/${target}/application`

/** GET /postings/{postingId}/application — 없으면 404 APPLICATION_NOT_FOUND(오류가 아니라 "아직 없음"), 없는 공고는 404 POSTING_NOT_FOUND. */
export async function getMyApplication(target: ApplicationTarget): Promise<Application> {
  const { data } = await http.get<RawApplication>(applicationPath(target))
  return normalizeApplication(data)
}

/**
 * PUT /postings/{postingId}/application — 없으면 만들고(201) 있으면 통째로 바꾼다(200). 본문 { status, memo?, appliedAt? }.
 * 400 INVALID_STATUS·INVALID_APPLIED_AT·VALIDATION_FAILED(메모 500자 초과), 404 POSTING_NOT_FOUND.
 * 실시간 공고를 처음 남길 때 목록에도 관심 저장에도 없으면 404 LIVE_POSTING_NOT_FOUND.
 */
export async function saveMyApplication(
  target: ApplicationTarget,
  payload: ApplicationPayload,
): Promise<Application> {
  const { data } = await http.put<RawApplication>(applicationPath(target), payload)
  return normalizeApplication(data)
}

/** DELETE /postings/{postingId}/application — 204. 이미 없어도 204 라 다시 눌러도 같다. */
export async function deleteMyApplication(target: ApplicationTarget): Promise<void> {
  await http.delete(applicationPath(target))
}

/**
 * GET /applications?status=&page=&size= — 수정이 최근인 순서. status 가 빈 값이면 전체.
 * 400 INVALID_STATUS·INVALID_PAGE. 응답은 { content, page, size, totalElements }.
 * includeLive 를 주면 실시간 공공기관 공고의 지원 상태도 같은 순서로 섞여 온다(그 항목은 postingId 가 null 이다).
 */
export async function listMyApplications({
  status = '',
  page = 0,
  includeLive = false,
}: ApplicationListQuery = {}): Promise<ApplicationPage> {
  const params: Record<string, string | number | boolean> = { page, size: APPLICATION_PAGE_SIZE }
  if (status) params.status = status
  if (includeLive) params.includeLive = true
  const { data } = await http.get<PageResponse<RawApplication>>('/applications', { params })
  const content = (data.content ?? []).map(normalizeApplication)
  return { ...data, content, totalElements: data.totalElements ?? content.length }
}
