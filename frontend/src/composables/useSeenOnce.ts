import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { whenBootRevealed } from '@/utils/bootLoading'
import { prefersReducedMotion } from '@/utils/motion'

/**
 * 그래프·막대가 화면에 처음 보이는 순간 true 가 된다. 이때 나타나는 애니메이션을 한 번 튼다.
 * 보이기 전에는 false 이고 그림은 최종 모양 그대로 둔다. 그래서 안 본 그래프를 인쇄해도 비어 있지 않다.
 * 새로고침 때는 전체 로딩 덮개가 걷힌 뒤부터 본다(덮개 아래에서 애니메이션이 끝나지 않게).
 * 움직임 줄이기 설정이거나 IntersectionObserver 가 없으면 계속 false 다(처음부터 최종 모양).
 */
export function useSeenOnce(target: Ref<Element | null>) {
  const isSeen = ref(false)
  let observer: IntersectionObserver | undefined
  let stopWaiting = () => {}

  function look() {
    const el = target.value
    if (!el) return
    const { top, bottom } = el.getBoundingClientRect()
    // 이미 화면 안이면 첫 그림 전에 바로 튼다(최종 모양이 한 번 번쩍이지 않게)
    if (top < window.innerHeight && bottom > 0) {
      isSeen.value = true
      return
    }
    observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      isSeen.value = true
      observer?.disconnect()
    })
    observer.observe(el)
  }

  onMounted(() => {
    if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) return
    stopWaiting = whenBootRevealed(look)
  })
  onBeforeUnmount(() => {
    stopWaiting()
    observer?.disconnect()
  })

  return isSeen
}
