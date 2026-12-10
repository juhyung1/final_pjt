import { ref } from 'vue'
import { toApiError } from '@/api/http'
import { rebuildAfterSnapshot } from '@/api/experiments'

/**
 * 회고 후 분석을 지금 기록으로 다시 만들고(POST /experiments/{id}/after-snapshot, 임주형 담당·병합 전) 결과를 알린다.
 * 실패해도 던지지 않고 false 를 돌려준다. 호출하는 쪽이 저장한 기록은 그대로 두고 비교 화면에서 다시 시도하게 한다.
 */
export function useAfterRebuild() {
  const rebuilding = ref(false)
  const error = ref('')

  async function rebuild(experimentId: number | string): Promise<boolean> {
    if (rebuilding.value) return false
    rebuilding.value = true
    error.value = ''
    try {
      await rebuildAfterSnapshot(experimentId)
      return true
    } catch (e) {
      error.value = toApiError(e).message
      return false
    } finally {
      rebuilding.value = false
    }
  }

  return { rebuilding, error, rebuild }
}
