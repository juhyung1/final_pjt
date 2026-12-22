import { onBeforeUnmount, ref, watch, type Ref } from 'vue'

/**
 * 목업 시연 영상의 타임라인. marks(ms)를 하나씩 지날 때마다 step 이 1 씩 올라가고,
 * 각 목업은 `step >= n` 으로 CSS 클래스를 바꿔 장면을 진행시킨다(전환은 CSS transition 이 맡는다).
 * - 순수 keyframes 로 하면 장면마다 퍼센트 계산이 어긋나기 쉬워 "단계 번호 + transition" 으로 단순화했다.
 * - active 가 false 면 타이머를 멈춰 CPU 를 쓰지 않고, 완성 화면(step = marks.length)을 보여 준다.
 * - 움직임 줄이기 설정이면 타이머 없이 완성 화면만 보여 준다.
 */
export function useMockTimeline(active: Ref<boolean>, marks: number[], loopMs = 8600) {
  const reduce =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const last = marks.length
  const step = ref(last)
  // true 인 동안 화면을 투명하게 하고 transition 을 끈다(끝 → 처음으로 돌아가는 순간을 가린다)
  const resetting = ref(false)
  let timers: ReturnType<typeof setTimeout>[] = []

  const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
  const clear = () => {
    timers.forEach(clearTimeout)
    timers = []
  }

  function play() {
    clear()
    resetting.value = true
    later(450, () => {
      step.value = 0
      requestAnimationFrame(() => requestAnimationFrame(() => (resetting.value = false)))
      marks.forEach((ms, i) => later(ms, () => (step.value = i + 1)))
      later(loopMs, play)
    })
  }

  watch(
    active,
    (on) => {
      if (reduce) return
      if (on) play()
      else {
        // 화면을 벗어나면 멈추고 완성 화면으로 둔다(중간 장면이 남아 빈 화면처럼 보이지 않게)
        clear()
        step.value = last
        resetting.value = false
      }
    },
    { immediate: true },
  )
  onBeforeUnmount(clear)

  return { step, resetting }
}
