// 지원 상태(JL19) 타입. 근거: ApplicationDtos.java(PutRequest·ApplicationItem), API 명세 v1.3 2.17절.

/** 서버가 받는 지원 상태 다섯 가지. 순서는 지원 흐름 순이다. */
export type ApplicationStatus = 'PLANNED' | 'APPLIED' | 'INTERVIEW' | 'OFFER' | 'REJECTED'

/** 서버 ApplicationDtos.ApplicationItem. appliedAt 은 yyyy-MM-dd, updatedAt 은 서울 시각 yyyy-MM-ddTHH:mm:ss. */
export interface RawApplication {
  id: number
  /** 등록 공고 번호. 실시간 공공기관 공고면 null 이고 livePostingId 가 온다. */
  postingId: number | null
  /** 실시간 공공기관 공고에만 온다(12/22). */
  livePostingId?: number | null
  title?: string | null
  company?: string | null
  expiresAt?: string | null
  expired?: boolean | null
  status?: string | null
  memo?: string | null
  appliedAt?: string | null
  updatedAt?: string | null
}

/** 화면 모양. 메모·지원일이 없으면 빈 문자열이라 입력칸에 그대로 넣는다. */
export interface Application {
  /** 저장 번호. 등록 공고와 실시간 공고는 표가 달라 서로 겹칠 수 있다. */
  id: number
  postingId: number | null
  /** 실시간 공공기관 공고에만 있다. */
  livePostingId?: number
  title: string
  company: string
  expiresAt: string | null
  /** 서버가 서울 날짜로 계산한 마감 여부. 값이 없으면 null. */
  expired: boolean | null
  status: string
  memo: string
  appliedAt: string
  updatedAt: string | null
}

/** 지원 상태를 남기는 공고. 번호만 주면 등록 공고다. */
export type ApplicationTarget = number | string | { livePostingId: number }

/** 입력칸 값. status 가 빈 문자열이면 아직 고르지 않은 것이다. */
export interface ApplicationForm {
  status: string
  memo: string
  appliedAt: string
}

/** PUT /postings/{id}/application 본문. 서버 ApplicationDtos.PutRequest. */
export interface ApplicationPayload {
  status: string
  memo: string | null
  appliedAt: string | null
}

/** 값 목록 한 칸. */
export interface ApplicationStatusOption {
  value: ApplicationStatus
  label: string
}

/** 화면이 오류로 받는 값. ApiError 가 이 모양을 만족한다(테스트는 { status, code, message } 만 던진다). */
export interface ApplicationError {
  status?: number
  code?: string
  message?: string
  fieldErrors?: { field: string; reason: string }[]
  requestId?: string | null
}

/** S-20 내 공고 관리의 상태. seq 는 불러오기 번호표, saved 는 서버가 가진 지금 값(없으면 null)이다. */
export interface ApplicationState {
  seq: number
  loading: boolean
  loadError: ApplicationError | null
  saved: Application | null
  saving: boolean
  deleting: boolean
  saveError: string
  fieldErrors: Record<string, string>
  deleteError: string
  /** 마지막 동작 결과. 입력을 고치면 화면이 지운다. */
  notice: '' | 'saved' | 'deleted'
}

/** S-21 지원 현황 목록의 상태. status 가 빈 문자열이면 전체, page 는 0부터. */
export interface ApplicationListState {
  seq: number
  loading: boolean
  error: ApplicationError | null
  items: Application[]
  total: number
  page: number
  status: string
}

export interface ApplicationListQuery {
  status?: string
  page?: number
  includeLive?: boolean
}

export interface ApplicationPage {
  content: Application[]
  totalElements: number
}
