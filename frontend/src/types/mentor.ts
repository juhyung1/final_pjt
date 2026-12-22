// 멘토 신청 도메인 타입. 서버 MentorApplicationDtos(API 명세 2.18)와 같은 모양이다.
export type MentorApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

/** 내 최근 신청 한 건(GET /mentor-applications/me, POST 응답). */
export interface MyMentorApplication {
  id: number
  field: string
  career: string
  intro: string
  status: MentorApplicationStatus
  rejectReason: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface MentorApplicationForm {
  field: string
  career: string
  intro: string
}

/** 운영자 목록 한 줄. */
export interface AdminMentorApplication extends MyMentorApplication {
  userId: number
  loginId: string
  nickname: string
}

export interface AdminMentorApplicationPage {
  content: AdminMentorApplication[]
  page: number
  size: number
  totalElements: number
}
