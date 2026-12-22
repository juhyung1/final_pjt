import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import { prefersReducedMotion } from './useScrollEngine'

// 요소가 화면에 들어오면 true. 스크롤 이벤트 대신 IntersectionObserver 를 쓴다.
// once(기본)면 한 번 켜진 뒤 그대로이고, 아니면 벗어날 때 다시 false 가 된다(화면에 보일 때만 재생하는 목업용).
// threshold 는 요소가 이만큼 보여야 "들어왔다"로 치는 비율이다.
// rootMargin 에 % 를 쓰지 않는다. 넓고 낮은 창에서 너비로 풀려 영영 들어오지 않을 수 있다(필요하면 높이로 계산한 px 를 준다).
// 동작 줄이기에서는 처음부터 true 라서 기다리지 않고 바로 보여 준다.
export function useInView(
  root: Ref<HTMLElement | null>,
  rootMargin = '0px',
  { threshold = 0, once = true } = {},
) {
  const inView = ref(false)
  let io: IntersectionObserver | null = null

  onMounted(() => {
    if (prefersReducedMotion() || !root.value || typeof IntersectionObserver === 'undefined') {
      inView.value = true
      return
    }
    io = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]
        if (!entry) return
        // 경계에서 비율이 threshold 보다 아주 조금 작게 올 수 있어 여유를 둔다.
        const seen = entry.isIntersecting && entry.intersectionRatio >= threshold - 0.01
        if (!once) inView.value = seen
        else if (seen) {
          inView.value = true
          io?.disconnect()
        }
      },
      { rootMargin, threshold },
    )
    io.observe(root.value)
  })
  onBeforeUnmount(() => io?.disconnect())
  return { inView }
}
