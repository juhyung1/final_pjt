// 오늘 남은 AI 횟수 조회(GET /ai-jobs/quota). 실패해도 로그인 화면으로 보내거나 오류 토스트를 띄우지 않는다.
import http from '@/api/http'
import type { AiQuota } from '@/types/aiQuota'
import { readAiQuota } from '@/utils/aiQuota'

/** 읽지 못하면 null. 오류를 던지지 않는다. */
export function fetchAiQuota(): Promise<AiQuota | null> {
  return readAiQuota(async () => {
    const { data } = await http.get<unknown>('/ai-jobs/quota', {
      skipAuthRedirect: true,
      skipErrorToast: true,
    })
    return data
  })
}
