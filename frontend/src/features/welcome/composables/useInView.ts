import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { prefersReducedMotion } from './useScrollEngine'

// 요소가 화면에 처음 들어오면 true 가 된다(한 번만). 스크롤 이벤트 대신 IntersectionObserver 를 쓴다.
// 동작 줄이기에서는 처음부터 true 라서 기다리지 않고 바로 보여 준다.
export function useInView(root: Ref<HTMLElement | null>, rootMargin = '0px 0px -12% 0px') {
  const inView = ref(false)
  let io: IntersectionObserver | null = null
  onMounted(() => {
    if (prefersReducedMotion() || !root.value || typeof IntersectionObserver === 'undefined') {
      inView.value = true
      return
    }
    io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        inView.value = true
        io?.disconnect()
      },
      { rootMargin },
    )
    io.observe(root.value)
  })
  onBeforeUnmount(() => io?.disconnect())
  return { inView }
}
