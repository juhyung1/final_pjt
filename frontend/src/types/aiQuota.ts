// 오늘 남은 AI 횟수(GET /ai-jobs/quota) 타입. 근거: AiJobDtos.QuotaResponse 와 API 명세 초안 v1.3 2.6절.

export interface AiQuota {
  /** 하루 한도(기본 20회). 모든 AI 기능이 함께 쓴다 */
  limit: number
  /** 오늘 쓴 횟수. 서버 오류로 실패한 작업은 세지 않는다 */
  used: number
  /** 남은 횟수. 0 아래로 내려가지 않는다 */
  remaining: number
  /** 한도가 새로 채워지는 시각(다음 한국 시간 자정, ISO-8601) */
  resetsAt: string
  /** true(운영자)면 한도를 받지 않는다. remaining 이 0이어도 요청할 수 있다 */
  unlimited: boolean
}
