// 직무·역량 사전 API (JL02): 직무 4종 목록·상세·기준선. 경로는 API 명세 초안 v1.3 2.4절을 따른다.
// 응답 필드 이름이 명세에 정해지지 않은 곳은 normalize* 에서 한 번에 맞춘다.
// 목록·상세는 공개 API 라 비회원도 부른다. 기준선만 회원 전용이라 로그인했을 때만 부른다.
import http from './http'

// 기준 종류: ERD 초안 v1.3 job_role.baseline_type·baseline_job_ability.baseline_type 의 값 목록.
export const BASELINE_TYPES = [
  { value: 'POSTING', label: '공고 기반 기준선' },
  { value: 'NCS', label: 'NCS 기반 기준선' },
]

export function baselineTypeLabel(value) {
  return BASELINE_TYPES.find((t) => t.value === value)?.label ?? String(value ?? '')
}

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined),
  )
}

// 역량 이름 필드가 명세에 없다. ERD 의 competency.display_name 을 기준으로 name 도 받아 준다.
function normalizeCompetency(c) {
  return { competencyId: c.competencyId ?? c.id, name: c.displayName ?? c.name ?? '' }
}

function normalizeSource(s) {
  return { name: s.name ?? '', baseDate: s.baseDate ?? null }
}

function normalizeJobRole(item) {
  return {
    id: item.id,
    name: item.name ?? '',
    summary: item.summary ?? '',
    description: item.description ?? '',
    coreCompetencies: (item.coreCompetencies ?? []).map(normalizeCompetency),
    exampleTasks: item.exampleTasks ?? [],
    careernet: item.careernet
      ? {
          jobName: item.careernet.jobName ?? '',
          summary: item.careernet.summary ?? '',
          syncedAt: item.careernet.syncedAt ?? null,
        }
      : null,
    baselineType: item.baselineType ?? null,
    sources: (item.sources ?? []).map(normalizeSource),
  }
}

/** GET /job-roles?keyword= — 직무 4종 목록. 배열 또는 페이지 응답을 모두 받는다. */
export async function listJobRoles(params) {
  const { data } = await http.get('/job-roles', { params: cleanParams(params) })
  const rows = Array.isArray(data) ? data : (data.content ?? [])
  return rows.map(normalizeJobRole)
}

/** GET /job-roles/{id} — 하는 일, 핵심 역량, 예시 작업, 커리어넷 설명, 출처·기준일 */
export async function getJobRole(id) {
  const { data } = await http.get(`/job-roles/${id}`)
  return normalizeJobRole(data)
}

/**
 * GET /job-roles/{id}/baseline — 회원 전용. 비회원은 부르지 않는다(401 이면 로그인 화면으로 튕긴다).
 * @returns {Promise<{ baselineType: string|null, source: string, baseDate: string|null, items: Array<{ id: number, name: string, hasRecord: boolean }> }>}
 */
export async function getJobRoleBaseline(id) {
  const { data } = await http.get(`/job-roles/${id}/baseline`)
  return {
    baselineType: data.baselineType ?? null,
    source: data.source ?? '',
    baseDate: data.baseDate ?? null,
    items: (data.items ?? []).map((item, index) => ({
      id: item.id ?? index,
      name: item.name ?? item.elementName ?? item.unitName ?? '',
      hasRecord: item.hasRecord === true,
    })),
  }
}
