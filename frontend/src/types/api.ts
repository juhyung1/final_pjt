// 백엔드 공통 응답 형식. 근거: ErrorResponse.java(오류), PageResponse.java(목록), API 명세 1.2·1.3절.

/** 입력 검증 오류 한 건. 서버 ErrorResponse.FieldError(field, reason) 와 같다. */
export interface FieldError {
  field: string
  reason: string
}

/**
 * 화면에서 쓰기 쉽게 바꾼 오류. 서버 오류 본문 { code, message, fieldErrors, requestId } 에
 * HTTP 상태(status)를 더했다. 서버 응답이 없으면(네트워크 오류) status 0, code 'NETWORK_ERROR'.
 */
export interface ApiError {
  status: number
  code: string
  message: string
  fieldErrors: FieldError[]
  requestId: string | null
}

/** 목록 응답. 서버 PageResponse(content, page, size, totalElements) 와 같다. */
export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
}
