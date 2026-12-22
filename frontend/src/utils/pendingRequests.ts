// 지금 응답을 기다리는 API 요청 수. 첫 화면 로딩(bootLoading)이 "첫 데이터가 다 왔는지"를 알려고 http.ts 가 세어 준다.
let pending = 0

export function requestStarted(): void {
  pending += 1
}

export function requestSettled(): void {
  pending = Math.max(0, pending - 1)
}

export function pendingRequestCount(): number {
  return pending
}
