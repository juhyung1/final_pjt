import { onScopeDispose, ref, watch } from 'vue'
import { countUpValue } from '@/utils/countUp'

const DEFAULT_DURATION_MS = 400

/**
 * 숫자를 처음 0(이후에는 직전 값)에서 목표까지 requestAnimationFrame 으로 올려 보여 준다.
 * 움직임 줄이기 설정이면 바로 최종 값을 보여 주고, 화면에서 사라지면 진행 중인 프레임을 취소한다.
 */
export function useCountUp(target: () => number, duration = DEFAULT_DURATION_MS) {
  const shown = ref(0)
  let frame = 0

  function stop() {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  function run(to: number) {
    stop()
    const reduce =
      typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || shown.value === to) {
      shown.value = to
      return
    }
    const from = shown.value
    const start = performance.now()
    const step = (now: number) => {
      shown.value = countUpValue(from, to, now - start, duration)
      frame = shown.value === to ? 0 : requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
  }

  watch(target, run, { immediate: true })
  onScopeDispose(stop)

  return shown
}
