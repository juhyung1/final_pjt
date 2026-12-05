// 공고 요구 역량 검수(JL05, A-02, 운영자 전용) 타입. 근거: RequirementReviewDtos.java(ReviewItem·ReviewRequest).

/** 검수 상태. 필터는 넷 다, 바꿀 때는 APPROVED·EDITED·EXCLUDED 만 보낸다. */
export type ReviewStatus = 'PENDING' | 'APPROVED' | 'EDITED' | 'EXCLUDED'

export interface ReviewStatusOption {
  value: ReviewStatus
  label: string
}

/** 서버 RequirementReviewDtos.ReviewItem. */
export interface RawReviewItem {
  id: number
  postingId: number
  postingTitle?: string | null
  company?: string | null
  jobRoleId?: number | null
  jobRoleName?: string | null
  competencyId?: number | null
  competencyName?: string | null
  skillId?: number | null
  skillName?: string | null
  requirementType?: string | null
  quote?: string | null
  quoteStart?: number | null
  quoteEnd?: number | null
  extractedBy?: string | null
  reviewStatus?: string | null
}

export interface ReviewItem {
  id: number
  postingId: number
  postingTitle: string
  company: string
  jobRoleName: string
  competencyId: number | null
  competencyName: string
  skillId: number | null
  skillName: string
  requirementType: string
  quote: string
  extractedBy: string
  reviewStatus: string | null
}

export interface ReviewListParams {
  reviewStatus?: string
  postingId?: number | string
  page?: number
  size?: number
}

export interface ReviewList {
  items: ReviewItem[]
  page: number
  size: number
  total: number
}

/** PATCH /admin/requirements/{id} 본문. 서버 ReviewRequest. 바꾼 값만 보낸다. */
export interface ReviewPayload {
  reviewStatus: string
  competencyId?: number
  skillId?: number
  requirementType?: string
}

/** 검수 카드의 "수정해서 승인" 입력값. 기술이 있으면 역량은 그 기술을 따르고, 기술을 지우면 역량을 직접 고른다. */
export interface ReviewEditForm {
  skill: { id: number; name: string } | null
  competencyId: number | string
  requirementType: string
}
