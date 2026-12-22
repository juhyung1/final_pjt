// responseType 'blob' 요청은 오류 본문도 Blob 이라 toApiError 가 code·message 를 읽지 못한다. JSON 으로 되돌려 놓는다.

/** 오류의 response.data 가 Blob 이면 JSON 객체로 바꾼다(JSON 이 아니면 비운다). 같은 오류를 돌려준다. */
export async function readBlobErrorBody(error: unknown): Promise<unknown> {
  const response = (error as { response?: { data?: unknown } } | null | undefined)?.response
  if (response?.data instanceof Blob) {
    try {
      response.data = JSON.parse(await response.data.text())
    } catch {
      // 프록시가 낸 HTML 처럼 JSON 이 아닌 본문. 비워 두면 toApiError 가 상태 코드로 안내한다.
      response.data = undefined
    }
  }
  return error
}
