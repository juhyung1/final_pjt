import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { createLeaveDecision } from '@/utils/draft'

/**
 * 저장하지 않는 입력이 남아 있을 때 화면을 나가려 하면 한 번 더 묻는다. 화면은 leaveOpen·confirmLeave 로 BaseConfirm 을 그린다.
 * 화면 이동은 앱 확인창으로 묻고, 새로고침·탭 닫기는 앱이 창을 띄울 수 없어 브라우저 기본 안내가 뜬다(beforeunload).
 * 임시저장까지 필요한 작성 폼은 useDraft 를 쓴다.
 */
export function useLeaveGuard(isDirty: () => boolean) {
  const leaveOpen = ref(false)
  const decision = createLeaveDecision()

  /** 확인창에서 "나가기": 막아 둔 이동을 그대로 이어 간다. */
  function confirmLeave() {
    leaveOpen.value = false
    decision.settle(true)
  }

  onBeforeRouteLeave(() => {
    if (!isDirty()) return true
    leaveOpen.value = true
    return decision.wait()
  })
  // "나가기" 없이 닫히면(취소·Esc) 이동을 취소한다. 나가기는 이미 답을 줘서 여기서는 아무 일도 없다.
  watch(leaveOpen, (open) => {
    if (!open) decision.settle(false)
  })

  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (isDirty()) event.preventDefault()
  }
  onMounted(() => window.addEventListener('beforeunload', onBeforeUnload))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

  return { leaveOpen, confirmLeave }
}
