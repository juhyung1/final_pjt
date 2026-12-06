// 공고 요구 역량 검수 API (JL05, A-02). 운영자 전용.
// 응답 모양은 백엔드 RequirementReviewDtos.ReviewItem 과 PageResponse 를 따른다(types/requirement.ts).
import http from './http'
import { cleanParams } from '../utils/cleanParams'
import type { PageResponse } from '@/types/api'
import type {
  RawReviewItem,
  ReviewItem,
  ReviewList,
  ReviewListParams,
  ReviewPayload,
  ReviewStatusOption,
} from '@/types/requirement'

// 검수 상태: 필터는 넷 다, 바꿀 때는 APPROVED·EDITED·EXCLUDED 만 보낸다.
export const REVIEW_STATUSES: ReviewStatusOption[] = [
  { value: 'PENDING', label: '대기' },
  { value: 'APPROVED', label: '승인' },
  { value: 'EDITED', label: '수정 승인' },
  { value: 'EXCLUDED', label: '제외' },
]

export function reviewStatusLabel(value: string | null | undefined): string {
  return REVIEW_STATUSES.find((s) => s.value === value)?.label ?? String(value ?? '')
}

function normalizeItem(item: RawReviewItem): ReviewItem {
  return {
    id: item.id,
    postingId: item.postingId,
    postingTitle: item.postingTitle ?? '',
    company: item.company ?? '',
    jobRoleName: item.jobRoleName ?? '',
    competencyId: item.competencyId ?? null,
    competencyName: item.competencyName ?? '',
    skillId: item.skillId ?? null,
    skillName: item.skillName ?? '',
    requirementType: item.requirementType ?? 'UNSPECIFIED',
    quote: item.quote ?? '',
    extractedBy: item.extractedBy ?? '',
    reviewStatus: item.reviewStatus ?? null,
  }
}

/** GET /admin/requirements?reviewStatus=&postingId=&page=&size= */
export async function listRequirements(params: ReviewListParams): Promise<ReviewList> {
  const { data } = await http.get<PageResponse<RawReviewItem>>('/admin/requirements', {
    params: cleanParams(params),
  })
  return {
    items: (data.content ?? []).map(normalizeItem),
    page: data.page ?? 0,
    size: data.size ?? 0,
    total: data.totalElements ?? 0,
  }
}

/**
 * PATCH /admin/requirements/{id} — 승인·수정·제외. 바꾼 값만 보낸다.
 * 기술을 보내면 역량은 그 기술의 역량을 따르고, 역량만 보내면 기술이 지워진다.
 * APPROVED 로 보내도 값이 바뀌었으면 서버가 EDITED 로 저장한다.
 */
export async function reviewRequirement(id: number, payload: ReviewPayload): Promise<ReviewItem> {
  const { data } = await http.patch<RawReviewItem>(
    `/admin/requirements/${id}`,
    cleanParams(payload),
  )
  return normalizeItem(data)
}
