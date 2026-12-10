import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { prefersReducedMotion, subscribeFrame } from '../composables/useScrollEngine'
import { reachedStage } from './stage'

// root 안의 [data-reveal="n"] 요소를 순서대로 지켜보고, 지금 화면 위치로 정한 단계(stage)를 돌려준다.
// 화면 쪽은 stage >= n 일 때 `is-in` 클래스만 켜면 되고, 등장 동작 자체는 CSS 트랜지션이 짧게 재생한다.
// 단계는 매 프레임 다시 계산한다(줄 수도 있다): 스크롤을 올려 요소가 기준선 아래로 내려가면 `is-in` 이 빠지며 다시 사라진다.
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
      const next = reachedStage(
        els.map((el, i) => ({ top: el.getBoundingClientRect().top, at: ats[i]! })),
        vh,
      )
      if (next !== stage.value) stage.value = next
    })
  })
  onBeforeUnmount(() => stop?.())

  return { stage }
}
