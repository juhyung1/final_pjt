import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { revealRootMargin } from '../closing/stage'
import { prefersReducedMotion } from './useScrollEngine'

// 요소가 화면에 처음 들어오면 true 가 된다(한 번만). 스크롤 이벤트 대신 IntersectionObserver 를 쓴다.
// line 은 기준선의 높이다(0 = 화면 맨 위, 1 = 맨 아래). 요소의 윗부분이 이 선을 넘어 올라오면 들어온 것으로 본다.
// rootMargin 의 % 는 root 너비로 풀릴 수 있어 넓고 낮은 창에서 영영 들어오지 않을 수 있다. 그래서 높이로 계산한 px 를 쓰고 크기가 바뀌면 다시 만든다.
// 동작 줄이기에서는 처음부터 true 라서 기다리지 않고 바로 보여 준다.
export function useInView(root: Ref<HTMLElement | null>, line = 0.88) {
  const inView = ref(false)
  let io: IntersectionObserver | null = null

  function stop() {
    io?.disconnect()
    io = null
    window.removeEventListener('resize', observe)
  }
  function observe() {
    io?.disconnect()
    if (!root.value) return
    io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        inView.value = true
        stop()
      },
      { rootMargin: revealRootMargin(window.innerHeight, line) },
    )
    io.observe(root.value)
  }

  onMounted(() => {
    if (prefersReducedMotion() || !root.value || typeof IntersectionObserver === 'undefined') {
      inView.value = true
      return
    }
    window.addEventListener('resize', observe)
    observe()
  })
  onBeforeUnmount(stop)
  return { inView }
}
