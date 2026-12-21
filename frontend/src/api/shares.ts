// JL15 멘토 읽기 전용 공유 API (S-31 공유 관리, S-32 공유 결과 보기, S-10 의 공유 모달).
// 경로·응답은 API 명세 v1.3 2.14절과 백엔드 ShareController·SharedViewController 를 따른다. 규칙(문구·한도)은 shareRules.ts 에 있다.
// 링크의 토큰 원문은 만들기·다시 만들기 응답에서 한 번만 받는다(서버에는 해시만 남는다). 화면 상태에만 두고 저장소·주소·로그에 남기지 않는다.
import http from './http'
import { buildShareRequest, buildShareUrl, normalizeShareList } from './shareRules'
import type {
  CreatedShare,
  ExtendedShare,
  RawShareList,
  RawSharedAnalysis,
  ShareList,
  ShareListParams,
  ShareOptions,
  ShareUrlResult,
  SharedAnalysis,
} from '@/types/share'

export * from './shareRules'
export * from './shareFlows'

function normalizeCreated(data: CreatedShare): CreatedShare {
  return { id: data.id, token: data.token, sharePath: data.sharePath, expiresAt: data.expiresAt }
}

/**
 * GET /shares?page=&size= — 내 공유 목록, 최근 만든 순. 토큰·분석 id 는 오지 않는다.
 * openCount 는 쪽과 상관없는 열려 있는 공유 전체 수다(한도 검사와 같은 조건). 한도·열린 개수는 이 값으로 판단한다.
 */
export async function listMyShares(params: ShareListParams): Promise<ShareList> {
  const { data } = await http.get<RawShareList>('/shares', { params })
  return normalizeShareList(data)
}

/**
 * POST /shares → 201 { id, token, sharePath, expiresAt }. 토큰은 이 응답에서만 볼 수 있다.
 * 400 INVALID_EXPIRY · 404 ANALYSIS_NOT_FOUND·JOB_ROLE_NOT_FOUND · 409 ANALYSIS_INVALIDATED·SHARE_LIMIT
 */
export async function createShare(options: ShareOptions): Promise<CreatedShare> {
  const { data } = await http.post<CreatedShare>('/shares', buildShareRequest(options))
  return normalizeCreated(data)
}

/** DELETE /shares/{id} → 204 (이미 회수·만료돼도 204). 남의 것·없는 것은 404 SHARE_NOT_FOUND */
export async function revokeShare(id: number): Promise<void> {
  await http.delete(`/shares/${id}`)
}

/** POST /shares/{id}/renew → 201 새 링크. 옛 링크는 같은 순간에 닫힌다. 새 링크를 못 만들면(409) 옛 링크도 그대로다. */
export async function renewShare(
  id: number,
  expiresInDays?: number | string,
): Promise<CreatedShare> {
  const { data } = await http.post<CreatedShare>(
    `/shares/${id}/renew`,
    expiresInDays === undefined ? undefined : { expiresInDays: Number(expiresInDays) },
  )
  return normalizeCreated(data)
}

/**
 * POST /shares/{id}/extend {days} → 200 { id, status, expiresAt }. 같은 링크(같은 주소)의 만료를 늘린다. 만료된 링크도 다시 열린다.
 * 400 INVALID_EXPIRY · 404 SHARE_NOT_FOUND · 409 SHARE_REVOKED·EXTEND_LIMIT·SHARE_LIMIT
 */
export async function extendShare(id: number, days: number | string): Promise<ExtendedShare> {
  const { data } = await http.post<ExtendedShare>(`/shares/${id}/extend`, { days: Number(days) })
  return { id: data.id, status: data.status, expiresAt: data.expiresAt ?? null }
}

/**
 * GET /shares/{id}/url → 복사할 전체 주소(origin + /shared/토큰). 화면에 보이지 않고 클립보드로만 보낸다.
 * 404 SHARE_NOT_FOUND · 409 SHARE_NOT_OPEN(회수·만료)·SHARE_NOT_COPYABLE(예전 링크)
 */
export async function getShareUrl(id: number, origin: string): Promise<string> {
  const { data } = await http.get<ShareUrlResult>(`/shares/${id}/url`)
  return buildShareUrl(data.sharePath, origin)
}

/**
 * GET /shared/{token} — 비로그인 공개 조회. 로그인도 쿠키도 보내지 않고, 401 이어도 로그인 화면으로 보내지 않는다.
 * 404 SHARE_NOT_FOUND(없음·회수·형식 오류는 같은 응답) · 410 SHARE_EXPIRED·SHARE_UNAVAILABLE
 */
export async function getSharedAnalysis(token: string): Promise<SharedAnalysis> {
  const { data } = await http.get<RawSharedAnalysis>(`/shared/${encodeURIComponent(token)}`, {
    withCredentials: false,
    skipAuthRedirect: true,
  })
  return {
    jobRoleName: data.jobRoleName ?? '',
    periodStart: data.periodStart ?? '',
    periodEnd: data.periodEnd ?? '',
    status: data.status ?? 'CURRENT',
    experienceScore: data.experienceScore ?? null,
    preferenceScore: data.preferenceScore ?? null,
    quadrant: data.quadrant ?? null,
    holdReason: data.holdReason ?? null,
    evidenceCount: data.evidenceCount ?? 0,
    sharedBy: data.sharedBy ?? '',
    expiresAt: data.expiresAt ?? null,
    // 근거 경험은 주인이 켠 경우에만 온다(키 자체가 없으면 null)
    experiences: Array.isArray(data.experiences)
      ? data.experiences.map((e, index) => ({
          key: index,
          doneDate: e.doneDate ?? '',
          type: e.type ?? '',
          task: e.task ?? '',
          competencies: (e.competencies ?? []).map((t, i) => ({
            competencyId: i,
            name: t.name ?? '',
            level: t.level ?? null,
          })),
        }))
      : null,
  }
}
