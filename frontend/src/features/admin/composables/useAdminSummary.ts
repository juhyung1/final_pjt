import { ref } from 'vue'
import { generatePostingSummaries } from '@/api/adminPostings'
import { toApiError } from '@/api/http'
import { summaryResultText } from '../adminSummaryText'
import type { ApiError } from '@/types/api'

export const SUMMARY_LIMIT_OPTIONS = [10, 20, 50] as const

/**
 * 공고 AI 요약 일괄 생성(운영자). 버튼을 누르면 서버가 요약 없는 공고를 limit 개 차례로 요약하고 건수를 돌려준다.
 * 화면 전체를 다시 불러오지 않는다(스크롤·목록 상태 유지). 한 번에 하나만 실행한다.
 */
export function useAdminSummary() {
  const limit = ref<number>(20)
  const running = ref(false)
  const message = ref('')
  const error = ref<ApiError | null>(null)

  async function run() {
    if (running.value) return
    running.value = true
    error.value = null
    message.value = ''
    try {
      message.value = summaryResultText(await generatePostingSummaries(limit.value))
    } catch (e) {
      error.value = toApiError(e)
    } finally {
      running.value = false
    }
  }

  return { limit, running, message, error, run }
}
