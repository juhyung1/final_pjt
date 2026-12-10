import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'
import { advanceStage, reachedStage } from './stage'

// root 안의 [data-reveal="n"] 요소를 순서대로 지켜보고, 도달한 가장 먼 단계(stage)를 돌려준다.
// 화면 쪽은 stage >= n 일 때 `is-in` 클래스만 켜면 되고, 등장 동작 자체는 CSS 트랜지션이 짧게 재생한다.
// 스크롤 값은 useScrollEngine 의 프레임 루프를 빌려 읽기만 한다(DOM 쓰기는 단계가 바뀔 때의 ref 변경뿐).
export function useRevealStage(root: Ref<HTMLElement | null>) {
  const stage = ref(0)
  let stop: (() => void) | null = null

  onMounted(() => {
    if (!root.value) return
    const els = Array.from(root.value.querySelectorAll<HTMLElement>('[data-reveal]')).sort(
      (a, b) => Number(a.dataset.reveal) - Number(b.dataset.reveal),
    )
    // 움직임 줄이기: 기다리지 않고 전부 보여 준다.
    if (prefersReducedMotion()) {
      stage.value = els.length
      return
    }
    const ats = els.map((el) => Number(el.dataset.revealAt) || 0.7)
    stop = subscribeFrame(({ vh }) => {
      const reached = reachedStage(
        els.map((el, i) => ({ top: el.getBoundingClientRect().top, at: ats[i]! })),
        vh,
      )
      const next = advanceStage(stage.value, reached)
      if (next !== stage.value) stage.value = next
      // 전부 나왔으면 더 읽을 필요가 없다.
      if (next >= els.length) {
        stop?.()
        stop = null
      }
    })
  })
  onBeforeUnmount(() => stop?.())

  return { stage }
}
