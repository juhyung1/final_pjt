// S-15 회고 화면에 들어올 때의 판단(순수 함수). 알림에서 ?aiJobId= 를 달고 들어오면 완료된 실험도 코칭 결과를 보여 준다.
import type { AiJobResponse } from '@/types/ai'
import type { RawCoaching } from '@/types/experiment'

/** input: 회고 입력 폼(진행 중) · result: 저장된 코칭 결과 보기(완료 + aiJobId) · detail: 실험 상세로 보냄 */
export type RetroEntry = 'input' | 'result' | 'detail'

export function retroEntry(status: string, aiJobId: string): RetroEntry {
  if (status === 'IN_PROGRESS') return 'input'
  return aiJobId ? 'result' : 'detail'
}

/**
 * 알림이 가리킨 AI 작업이 이 실험의 회고 코칭(RETRO)인지. 서버 응답은 feature 를 주고, 끝난 작업의 result 에는 experimentId 가 있다.
 * 아직 안 끝났거나 실패한 작업에는 result 가 없어 실험까지는 확인할 수 없다(남의 작업은 서버가 404 로 막는다).
 */
export function isRetroJobOf(
  job: Pick<AiJobResponse<RawCoaching>, 'feature' | 'result'>,
  experimentId: number,
): boolean {
  if (job.feature !== 'RETRO') return false
  const owner = job.result?.experimentId
  return owner === undefined || owner === null || owner === experimentId
}
