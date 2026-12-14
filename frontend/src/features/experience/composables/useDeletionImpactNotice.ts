import { ref } from 'vue'
import type { DeletionImpact } from '@/types/experience'
import { loadDeletionImpactNotice } from '@/utils/deletionImpact'

/**
 * 삭제 확인 모달을 열 때 함께 사라질 챌린지 인증 안내를 불러온다.
 * 조회 중에도 삭제는 할 수 있고, 실패하면 안내 없이 기존 문장만 보인다. 늦게 온 이전 응답은 버린다.
 */
export function useDeletionImpactNotice() {
  const notice = ref('')
  let seq = 0

  function reset() {
    seq++
    notice.value = ''
  }

  async function load(fetchImpact: () => Promise<DeletionImpact>, subject = '기록') {
    reset()
    const mine = seq
    const text = await loadDeletionImpactNotice(fetchImpact, subject)
    if (mine === seq) notice.value = text
  }

  /** 기존 문장 뒤에 안내가 있으면 줄을 바꿔 덧붙인다. */
  function withNotice(base: string) {
    return notice.value ? `${base}\n${notice.value}` : base
  }

  return { notice, load, reset, withNotice }
}
