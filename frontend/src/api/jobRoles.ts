// 직무·역량 사전 API (JL02): 직무 4종 목록·상세·기준선. 경로는 API 명세 초안 v1.3 2.4절을 따른다.
// 응답 모양은 백엔드 DTO(JobRoleSummaryResponse·JobRoleDetailResponse·BaselineResponse)를 따른다(types/jobRole.ts).
// 화면이 쓰는 모양으로는 normalize* 에서 한 번에 바꾼다.
// 목록·상세는 공개 API 라 비회원도 부른다. 기준선만 회원 전용이라 로그인했을 때만 부른다.
import http from './http'
import { cleanParams } from '../utils/cleanParams'
import type { Option } from '@/types/common'
import type {
  Baseline,
  BaselineType,
  JobRole,
  JobRoleCompetency,
  JobRoleListParams,
  JobRoleSource,
  RawBaseline,
  RawJobRole,
  RawJobRoleCompetency,
  RawJobRoleSource,
} from '@/types/jobRole'

// 기준 종류: ERD 초안 v1.3 job_role.baseline_type·baseline_job_ability.baseline_type 의 값 목록.
export const BASELINE_TYPES: Option<BaselineType>[] = [
  { value: 'POSTING', label: '공고 기반 기준선' },
  { value: 'NCS', label: 'NCS 기반 기준선' },
]

export function baselineTypeLabel(value: string | null | undefined): string {
  return BASELINE_TYPES.find((t) => t.value === value)?.label ?? String(value ?? '')
}

// 목록은 핵심 역량을 이름 문자열로, 상세는 { id, displayName } 으로 준다.
function normalizeCompetency(c: string | RawJobRoleCompetency): JobRoleCompetency {
  if (typeof c === 'string') return { competencyId: c, name: c }
  return { competencyId: c.competencyId ?? c.id, name: c.displayName ?? c.name ?? '' }
}

function normalizeSource(s: RawJobRoleSource): JobRoleSource {
  return { name: s.name ?? '', baseDate: s.baseDate ?? null }
}

function normalizeJobRole(item: RawJobRole): JobRole {
  const careerNet = item.careerNet ?? item.careernet
  return {
    id: item.id,
    name: item.name ?? '',
    summary: item.summary ?? '',
    description: item.description ?? '',
    coreCompetencies: (item.competencies ?? item.coreCompetencies ?? []).map(normalizeCompetency),
    exampleTasks: item.exampleTasks ?? [],
    careernet: careerNet
      ? {
          jobName: careerNet.jobName ?? '',
          summary: careerNet.summary ?? '',
          syncedAt: careerNet.syncedAt ?? null,
        }
      : null,
    baselineType: item.baselineType ?? null,
    sources: (item.sources ?? []).map(normalizeSource),
  }
}

/** GET /job-roles?keyword= — 직무 4종 목록. 배열 또는 페이지 응답을 모두 받는다. */
export async function listJobRoles(params?: JobRoleListParams): Promise<JobRole[]> {
  const { data } = await http.get<RawJobRole[] | { content?: RawJobRole[] }>('/job-roles', {
    params: cleanParams(params),
  })
  const rows = Array.isArray(data) ? data : (data.content ?? [])
  return rows.map(normalizeJobRole)
}

/** GET /job-roles/{id} — 하는 일, 핵심 역량, 예시 작업, 커리어넷 설명, 출처·기준일 */
export async function getJobRole(id: number | string): Promise<JobRole> {
  const { data } = await http.get<RawJobRole>(`/job-roles/${id}`)
  return normalizeJobRole(data)
}

/**
 * GET /job-roles/{id}/baseline — 회원 전용. 비회원은 부르지 않는다(401 이면 로그인 화면으로 튕긴다).
 * 항목의 hasRecord 는 서버 status 가 MY_RECORD 인 것이다.
 */
export async function getJobRoleBaseline(id: number | string): Promise<Baseline> {
  const { data } = await http.get<RawBaseline>(`/job-roles/${id}/baseline`)
  const items = data.items ?? []
  // 출처·기준일은 항목마다 온다. 화면에는 첫 항목 값을 대표로 보여 준다.
  return {
    baselineType: data.baselineType ?? null,
    source: data.source ?? items[0]?.source ?? '',
    baseDate: data.baseDate ?? items[0]?.baseDate ?? null,
    items: items.map((item, index) => ({
      id: item.id ?? index,
      name: item.elementName ?? item.unitName ?? item.name ?? '',
      hasRecord: item.status === 'MY_RECORD',
    })),
  }
}
