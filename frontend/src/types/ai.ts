// AI 작업(POST /ai-jobs) 타입. 근거: AiJobDtos.java(CreateRequest·JobResponse·Error)와 API 명세 초안 v1.3 2.6절.

/** 요청 feature. AiJobDtos.CreateRequest 의 값 목록이고, EXTRACT 는 공고 요구 추출(/admin/postings/{id}/extract)이다. */
export type AiFeature =
  | 'ASSISTANT'
  | 'BRIEFING'
  | 'EXPERIMENT'
  | 'RETRO'
  | 'POSTING_HELPER'
  | 'COVER_DRAFT'
  | 'COVER_REVIEW'
  | 'COVER_REWRITE'
  | 'SKILL_TAG'
  | 'JOB_COMPARE'
  | 'EXTRACT'

/** 화면이 보는 작업 상태. 서버 상태(PENDING·RUNNING·SUCCEEDED·FAILED)에 접수 전(idle)과 시간 초과(timeout)를 더했다. */
export type AiJobStatus = 'idle' | 'pending' | 'running' | 'succeeded' | 'failed' | 'timeout'

/** 서버 AiJobDtos.Error. 네트워크 오류 등으로 화면이 만든 ApiError 도 이 모양을 만족한다. */
export interface AiJobError {
  code: string
  message: string
  /** 요청 자체가 실패했을 때(ApiError)만 있는 HTTP 상태. 서버 작업 오류에는 없다. */
  status?: number
}

/** 서버 AiJobDtos.JobResponse. result 는 SUCCEEDED 일 때만, error 는 FAILED 일 때만 있다. */
export interface AiJobResponse<TResult> {
  id: number
  feature?: string
  status: string
  result?: TResult | null
  error?: AiJobError | null
  /** 작업이 SUCCEEDED·FAILED 가 된 시각(ISO-8601, 서버 시간대). 진행 중이거나 이전 서버면 없다. */
  finishedAt?: string | null
}

/** start() 에 합쳐 보내는 요청 본문 값(snapshotId·jobRoleId·experimentId·postingId·questions 등). */
export type AiJobPayload = Record<string, unknown>

export interface AiJobStartOptions {
  /** 같은 작업을 다시 열 때 쓰는 고정 키. 같은 키면 서버가 기존 작업을 돌려준다. */
  idempotencyKey?: string
}
