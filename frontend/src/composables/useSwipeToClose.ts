import { onBeforeUnmount, type Ref } from 'vue'
import { shouldCloseBySwipe } from '@/utils/swipeClose'

const CLOSE_MS = 200

/**
 * 아래로 끌어 닫는 시트. 손잡이 요소의 포인터 이벤트(handlers)를 달면 패널(panel)이 손가락을 따라 내려오고(transform 만, 끄는 동안 전환 없음),
 * 놓을 때 80px 넘게 끌었거나 빠르게 튕겼으면 화면 밖으로 내려보낸 뒤 close 를 부른다. 아니면 200ms 에 제자리로 돌아온다.
 * 움직임 줄이기 설정이면 패널이 따라 내려오지 않고, 놓을 때 거리 기준만 본다.
 * 손잡이에는 touch-action: none(Tailwind touch-none)을 줘야 브라우저 스크롤과 겹치지 않는다.
 */
export function useSwipeToClose(panel: Ref<HTMLElement | null>, close: () => void) {
  let startY = 0
  let startTime = 0
  let dy = 0
  let isActive = false
  let closeTimer: ReturnType<typeof setTimeout> | undefined

  const isReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

  function reset() {
    const el = panel.value
    if (!el) return
    el.style.transition = ''
    el.style.transform = ''
  }

  function onPointerdown(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = panel.value
    if (!el) return
    isActive = true
    startY = e.clientY
    startTime = e.timeStamp
    dy = 0
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    el.style.transition = 'none'
  }

  function onPointermove(e: PointerEvent) {
    if (!isActive) return
    dy = Math.max(0, e.clientY - startY)
    if (!isReduced() && panel.value) panel.value.style.transform = `translateY(${dy}px)`
  }

  function finish(e: PointerEvent, cancelled: boolean) {
    if (!isActive) return
    isActive = false
    const el = panel.value
    if (!el) return
    if (!cancelled && shouldCloseBySwipe(dy, e.timeStamp - startTime)) {
      el.style.transition = `transform ${CLOSE_MS}ms var(--ease-out-soft)`
      el.style.transform = `translateY(${window.innerHeight}px)`
      closeTimer = setTimeout(close, CLOSE_MS)
      return
    }
    // 제자리로: 전환을 켜고 transform 을 비우면 200ms 에 돌아온다
    el.style.transition = `transform ${CLOSE_MS}ms var(--ease-out-soft)`
    el.style.transform = ''
    closeTimer = setTimeout(reset, CLOSE_MS)
  }

  onBeforeUnmount(() => clearTimeout(closeTimer))

  return {
    onPointerdown,
    onPointermove,
    onPointerup: (e: PointerEvent) => finish(e, false),
    onPointercancel: (e: PointerEvent) => finish(e, true),
  }
}
