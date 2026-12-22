import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { prefersReducedMotion } from '../composables/useScrollEngine'
import { reachedStage, revealRootMargin } from './stage'

// root 안의 [data-reveal="n"] 요소를 순서대로 지켜보고, 지금 화면 위치로 정한 단계(stage)를 돌려준다.
// 화면 쪽은 stage >= n 일 때 `is-in` 클래스만 켜면 되고, 등장 동작 자체는 CSS 트랜지션이 짧게 재생한다.
// 매 프레임 스크롤을 읽지 않고, 요소가 기준선(rootMargin)을 넘나들 때만 IntersectionObserver 가 단계를 다시 계산한다.
export function useRevealStage(root: Ref<HTMLElement | null>) {
  const stage = ref(0)
  let observers: IntersectionObserver[] = []
  let onResize: (() => void) | null = null

  const disconnect = () => observers.forEach((io) => io.disconnect())

  onMounted(() => {
    if (!root.value) return
    const els = Array.from(root.value.querySelectorAll<HTMLElement>('[data-reveal]')).sort(
      (a, b) => Number(a.dataset.reveal) - Number(b.dataset.reveal),
    )
    // 움직임 줄이기·관찰 불가: 기다리지 않고 전부 보여 준다.
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      stage.value = els.length
      return
    }
    const ats = els.map((el) => Number(el.dataset.revealAt) || 0.7)
    const compute = () => {
      const vh = window.innerHeight
      const next = reachedStage(
        els.map((el, i) => ({ top: el.getBoundingClientRect().top, at: ats[i]! })),
        vh,
      )
      if (next !== stage.value) stage.value = next
    }
    // 기준선과 같은 높이에서 걸리도록 높이 기반 px 로 아래쪽을 잘라 관찰한다. 크기가 바뀌면 다시 만든다.
    // 관찰기 하나는 경계가 하나라서, 요소마다 기준선(data-reveal-at)이 다르면 기준선별로 만든다.
    const observe = () => {
      disconnect()
      observers = [...new Set(ats)].map((line) => {
        const io = new IntersectionObserver(compute, {
          rootMargin: revealRootMargin(window.innerHeight, line),
        })
        els.filter((_, i) => ats[i] === line).forEach((el) => io.observe(el))
        return io
      })
      compute()
    }
    onResize = observe
    window.addEventListener('resize', onResize)
    observe()
  })
  onBeforeUnmount(() => {
    disconnect()
    if (onResize) window.removeEventListener('resize', onResize)
  })

  return { stage }
}
